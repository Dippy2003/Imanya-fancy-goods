package service

import (
	"context"
	"strings"
	"testing"

	auditRepo "distribution-management/internal/audit/repository"
	auditSvc "distribution-management/internal/audit/service"
	cartRepo "distribution-management/internal/carts/repository"
	custRepo "distribution-management/internal/customers/repository"
	custSvc "distribution-management/internal/customers/service"
	invRepo "distribution-management/internal/inventory/repository"
	invSvc "distribution-management/internal/inventory/service"
	"distribution-management/internal/orders/dto"
	orderRepo "distribution-management/internal/orders/repository"
	whatsappSvc "distribution-management/internal/whatsapp/service"

	"gorm.io/gorm"
)

func newShippingTestService(t *testing.T) (OrderService, *gorm.DB) {
	t.Helper()
	db := setupPaymentWorkflowDB(t)
	aSvc := auditSvc.NewAuditService(auditRepo.NewAuditRepository(db))
	cRepo := custRepo.NewCustomerRepository(db)
	svc := NewOrderService(
		orderRepo.NewOrderRepository(db), cartRepo.NewCartRepository(db), cRepo,
		custSvc.NewCustomerService(cRepo, aSvc),
		invSvc.NewInventoryService(invRepo.NewInventoryRepository(db), aSvc, db),
		nil, whatsappSvc.NewWhatsAppService("94766611606", "Order:"), aSvc, db,
	)
	return svc, db
}

func stockOf(t *testing.T, db *gorm.DB) (current, allocated int) {
	t.Helper()
	if err := db.Table("product_stock").Select("current_stock, allocated_stock").
		Where("product_id = 'p-1'").Row().Scan(&current, &allocated); err != nil {
		t.Fatalf("read stock: %v", err)
	}
	return current, allocated
}

// paidOrder places a guest order for qty units of p-1 and verifies its payment.
func paidOrder(t *testing.T, svc OrderService, session, phone string, qty int) *dto.OrderResponse {
	t.Helper()
	ctx := context.Background()
	o, err := svc.GuestCheckout(ctx, session, &dto.GuestCheckoutRequest{
		FirstName: "Nimal", LastName: "Silva", WhatsAppNumber: phone,
		DeliveryAddress: "8 Temple Rd", City: "Galle", Province: "Southern Province",
		Items: []dto.GuestCheckoutItemInput{{ProductID: "p-1", Quantity: qty}},
	}, "127.0.0.1", "test")
	if err != nil {
		t.Fatalf("GuestCheckout: %v", err)
	}
	if _, err := svc.UpdatePaymentStatus(ctx, "admin-1", o.ID, "PAYMENT_VERIFIED", "Slip checked", "ADMIN", "127.0.0.1", "test"); err != nil {
		t.Fatalf("verify payment: %v", err)
	}
	return o
}

func TestShippingWorkflow(t *testing.T) {
	svc, db := newShippingTestService(t)
	ctx := context.Background()

	order := paidOrder(t, svc, "sess-ship-1", "0771112222", 2)
	if _, err := svc.UpdateStatus(ctx, "admin-1", order.ID, "PROCESSING", "Packing", "127.0.0.1", "test"); err != nil {
		t.Fatalf("PROCESSING: %v", err)
	}
	if cur, alloc := stockOf(t, db); cur != 10 || alloc != 2 {
		t.Fatalf("before shipping expected current=10 allocated=2, got %d/%d", cur, alloc)
	}

	// Cannot ship without courier details
	if _, err := svc.UpdateStatus(ctx, "admin-1", order.ID, "SHIPPED", "", "127.0.0.1", "test"); err == nil ||
		!strings.Contains(err.Error(), "courier") {
		t.Fatalf("expected shipping without courier to fail, got %v", err)
	}

	if _, err := svc.UpdateShipping(ctx, "admin-1", order.ID, &dto.UpdateShippingRequest{
		CourierName: "Domex",
	}, "127.0.0.1", "test"); err == nil ||
		!strings.Contains(err.Error(), "Farder Domestic") {
		t.Fatalf("expected another courier name to be rejected, got %v", err)
	}

	// Tracking links must be http(s)
	for _, bad := range []string{"javascript:alert(1)", "domex.lk/track", "ftp://x.lk/1"} {
		if _, err := svc.UpdateShipping(ctx, "admin-1", order.ID, &dto.UpdateShippingRequest{
			CourierName: "Farder Domestic", TrackingURL: bad,
		}, "127.0.0.1", "test"); err == nil {
			t.Fatalf("expected tracking link %q to be rejected", bad)
		}
	}

	saved, err := svc.UpdateShipping(ctx, "admin-1", order.ID, &dto.UpdateShippingRequest{
		CourierName: "  Farder Domestic  ", TrackingNumber: "DX-55821", TrackingURL: "https://www.domex.lk/track?id=DX-55821",
		ShippingNotes: "Expected in 2-3 working days",
	}, "127.0.0.1", "test")
	if err != nil {
		t.Fatalf("UpdateShipping: %v", err)
	}
	if saved.CourierName != "Farder Domestic" || saved.TrackingNumber != "DX-55821" || saved.ShippingNotes == "" || saved.Status != "PROCESSING" {
		t.Fatalf("shipping details not saved correctly: %+v", saved)
	}

	// Ship: stock leaves the warehouse now
	shipped, err := svc.UpdateStatus(ctx, "admin-1", order.ID, "SHIPPED", "Handed to Farder Domestic", "127.0.0.1", "test")
	if err != nil {
		t.Fatalf("SHIPPED: %v", err)
	}
	if shipped.Status != "SHIPPED" || shipped.ShippedAt == nil || shipped.DeliveredAt != nil {
		t.Fatalf("unexpected shipped order: status=%s shipped_at=%v delivered_at=%v", shipped.Status, shipped.ShippedAt, shipped.DeliveredAt)
	}
	if cur, alloc := stockOf(t, db); cur != 8 || alloc != 0 {
		t.Fatalf("after shipping expected current=8 allocated=0, got %d/%d", cur, alloc)
	}

	// Shipped orders cannot be cancelled, and the courier cannot be removed
	if _, err := svc.UpdateStatus(ctx, "admin-1", order.ID, "CANCELLED", "Changed mind", "127.0.0.1", "test"); err == nil {
		t.Fatal("expected cancelling a shipped order to fail")
	}
	if _, err := svc.UpdateShipping(ctx, "admin-1", order.ID, &dto.UpdateShippingRequest{TrackingNumber: "X"}, "127.0.0.1", "test"); err == nil {
		t.Fatal("expected removing the courier from a shipped order to fail")
	}
	// ...but a typo in the tracking number can still be corrected
	fixed, err := svc.UpdateShipping(ctx, "admin-1", order.ID, &dto.UpdateShippingRequest{
		CourierName: "Farder Domestic", TrackingNumber: "DX-55812", TrackingURL: "https://www.domex.lk/track?id=DX-55812",
	}, "127.0.0.1", "test")
	if err != nil || fixed.TrackingNumber != "DX-55812" || fixed.Status != "SHIPPED" {
		t.Fatalf("expected tracking correction on shipped order, got err=%v order=%+v", err, fixed)
	}

	// The guest tracking page shows the shipment
	tracked, err := svc.GetGuestOrder(ctx, order.OrderNumber, order.GuestAccessToken, "")
	if err != nil {
		t.Fatalf("GetGuestOrder: %v", err)
	}
	if tracked.CourierName != "Farder Domestic" || tracked.TrackingNumber != "DX-55812" || tracked.TrackingURL == "" {
		t.Fatalf("guest tracking is missing shipment details: %+v", tracked)
	}

	// Delivered: no second stock deduction
	done, err := svc.UpdateStatus(ctx, "admin-1", order.ID, "COMPLETED", "Delivered", "127.0.0.1", "test")
	if err != nil {
		t.Fatalf("COMPLETED: %v", err)
	}
	if done.DeliveredAt == nil || done.ShippedAt == nil {
		t.Fatalf("expected shipped_at and delivered_at to be set, got %v / %v", done.ShippedAt, done.DeliveredAt)
	}
	if cur, alloc := stockOf(t, db); cur != 8 || alloc != 0 {
		t.Fatalf("completing a shipped order must not deduct stock again, got current=%d allocated=%d", cur, alloc)
	}
}

func TestCompleteWithoutShippingStillDeductsOnce(t *testing.T) {
	svc, db := newShippingTestService(t)
	ctx := context.Background()

	// Store pickup: confirmed then completed directly
	order := paidOrder(t, svc, "sess-pickup", "0773334444", 3)
	if _, err := svc.UpdateStatus(ctx, "admin-1", order.ID, "CONFIRMED", "", "127.0.0.1", "test"); err != nil {
		t.Fatalf("CONFIRMED: %v", err)
	}
	done, err := svc.UpdateStatus(ctx, "admin-1", order.ID, "COMPLETED", "Collected in store", "127.0.0.1", "test")
	if err != nil {
		t.Fatalf("COMPLETED: %v", err)
	}
	if done.DeliveredAt == nil || done.ShippedAt != nil {
		t.Fatalf("pickup order should have delivered_at only, got shipped=%v delivered=%v", done.ShippedAt, done.DeliveredAt)
	}
	if cur, alloc := stockOf(t, db); cur != 7 || alloc != 0 {
		t.Fatalf("expected current=7 allocated=0, got %d/%d", cur, alloc)
	}

	// Pending orders cannot jump straight to shipped
	pending, err := svc.GuestCheckout(ctx, "sess-early", &dto.GuestCheckoutRequest{
		FirstName: "Kumari", LastName: "Perera", WhatsAppNumber: "0775556666",
		DeliveryAddress: "3 Hill St", City: "Kandy", Province: "Central Province",
		Items: []dto.GuestCheckoutItemInput{{ProductID: "p-1", Quantity: 1}},
	}, "127.0.0.1", "test")
	if err != nil {
		t.Fatalf("GuestCheckout: %v", err)
	}
	if _, err := svc.UpdateShipping(ctx, "admin-1", pending.ID, &dto.UpdateShippingRequest{CourierName: "Farder Domestic"}, "127.0.0.1", "test"); err != nil {
		t.Fatalf("shipping details can be prepared early: %v", err)
	}
	if _, err := svc.UpdateStatus(ctx, "admin-1", pending.ID, "SHIPPED", "", "127.0.0.1", "test"); err == nil {
		t.Fatal("expected PENDING -> SHIPPED to be rejected")
	}

	// Cancelled orders cannot get shipping details
	if _, err := svc.UpdateStatus(ctx, "admin-1", pending.ID, "CANCELLED", "Out of area", "127.0.0.1", "test"); err != nil {
		t.Fatalf("CANCELLED: %v", err)
	}
	if _, err := svc.UpdateShipping(ctx, "admin-1", pending.ID, &dto.UpdateShippingRequest{CourierName: "Farder Domestic"}, "127.0.0.1", "test"); err == nil {
		t.Fatal("expected shipping details on a cancelled order to be rejected")
	}
}
