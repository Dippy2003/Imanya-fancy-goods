package service_test

import (
	"context"
	"strings"
	"testing"

	auditRepo "distribution-management/internal/audit/repository"
	auditSvc "distribution-management/internal/audit/service"
	invRepo "distribution-management/internal/inventory/repository"
	invSvc "distribution-management/internal/inventory/service"
	"distribution-management/internal/procurement/dto"
	procRepo "distribution-management/internal/procurement/repository"
	procSvc "distribution-management/internal/procurement/service"
	supplierRepo "distribution-management/internal/suppliers/repository"

	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

// newProcurementTestEnv builds the service on an in-memory SQLite database with one
// supplier and two products (p-a: 5 in stock, p-b: none yet).
func newProcurementTestEnv(t *testing.T) (procSvc.ProcurementService, *gorm.DB) {
	t.Helper()
	db, err := gorm.Open(sqlite.Open("file:"+t.Name()+"?mode=memory&cache=shared"), &gorm.Config{})
	require.NoError(t, err)

	uuidDefault := "DEFAULT (lower(hex(randomblob(16))))"
	require.NoError(t, db.Exec(`
		CREATE TABLE users (id TEXT PRIMARY KEY, role_id INTEGER, username TEXT, email TEXT, first_name TEXT, last_name TEXT, is_active BOOLEAN DEFAULT TRUE);
		CREATE TABLE suppliers (id TEXT PRIMARY KEY, name TEXT, contact_person TEXT, email TEXT, phone TEXT, address TEXT, is_active BOOLEAN DEFAULT TRUE, created_at DATETIME, updated_at DATETIME);
		CREATE TABLE categories (id INTEGER PRIMARY KEY, name TEXT, slug TEXT, is_active BOOLEAN DEFAULT TRUE);
		CREATE TABLE products (id TEXT PRIMARY KEY, category_id INTEGER, sku TEXT, name TEXT, slug TEXT, description TEXT, unit_of_measure TEXT,
			cost_price REAL, selling_price REAL, min_order_quantity INTEGER DEFAULT 1, is_discount_enabled BOOLEAN DEFAULT FALSE,
			discount_percent REAL DEFAULT 0, discount_start_date DATETIME, discount_end_date DATETIME, is_active BOOLEAN DEFAULT TRUE,
			created_at DATETIME, updated_at DATETIME,
			deleted_at DATETIME);
		CREATE TABLE product_stock (id TEXT PRIMARY KEY `+uuidDefault+`, product_id TEXT UNIQUE, current_stock INTEGER DEFAULT 0,
			allocated_stock INTEGER DEFAULT 0, low_stock_threshold INTEGER DEFAULT 5, updated_at DATETIME);
		CREATE TABLE stock_movements (id TEXT PRIMARY KEY `+uuidDefault+`, product_id TEXT, user_id TEXT, movement_type TEXT,
			quantity_changed INTEGER, quantity_before INTEGER, quantity_after INTEGER, reference_id TEXT, notes TEXT, created_at DATETIME);
		CREATE TABLE purchase_orders (id TEXT PRIMARY KEY `+uuidDefault+`, po_number TEXT UNIQUE NOT NULL, supplier_id TEXT, created_by TEXT,
			status TEXT DEFAULT 'DRAFT', total_amount REAL DEFAULT 0, expected_delivery_date DATETIME, notes TEXT, created_at DATETIME, updated_at DATETIME);
		CREATE TABLE purchase_order_items (id TEXT PRIMARY KEY `+uuidDefault+`, purchase_order_id TEXT, product_id TEXT,
			quantity_ordered INTEGER, quantity_received INTEGER DEFAULT 0, unit_cost REAL, subtotal REAL);
		CREATE TABLE goods_receipts (id TEXT PRIMARY KEY `+uuidDefault+`, receipt_number TEXT UNIQUE NOT NULL, purchase_order_id TEXT,
			received_by TEXT, received_at DATETIME, notes TEXT);
		CREATE TABLE goods_receipt_items (id TEXT PRIMARY KEY `+uuidDefault+`, goods_receipt_id TEXT, product_id TEXT, quantity_received INTEGER);
		CREATE TABLE audit_logs (id TEXT PRIMARY KEY `+uuidDefault+`, user_id TEXT, action TEXT, entity_name TEXT, entity_id TEXT,
			old_values TEXT, new_values TEXT, ip_address TEXT, user_agent TEXT, created_at DATETIME);

		INSERT INTO users (id, role_id, username, email, first_name, last_name) VALUES ('staff-1', 2, 'inventory', 'inv@imanya.local', 'Ishara', 'Store');
		INSERT INTO suppliers (id, name, is_active) VALUES ('sup-1', 'Guangzhou Gifts Co', 1);
		INSERT INTO categories (id, name, slug) VALUES (1, 'Gifts', 'gifts');
		INSERT INTO products (id, category_id, sku, name, slug, unit_of_measure, cost_price, selling_price, is_active)
			VALUES ('p-a', 1, 'GB-01', 'Gift Box', 'gift-box', 'Unit', 200, 500, 1),
			       ('p-b', 1, 'RB-01', 'Ribbon Roll', 'ribbon-roll', 'Unit', 50, 120, 1);
		INSERT INTO product_stock (product_id, current_stock, allocated_stock) VALUES ('p-a', 5, 0);
	`).Error)

	aSvc := auditSvc.NewAuditService(auditRepo.NewAuditRepository(db))
	inv := invSvc.NewInventoryService(invRepo.NewInventoryRepository(db), aSvc, db)
	svc := procSvc.NewProcurementService(procRepo.NewProcurementRepository(db), supplierRepo.NewSupplierRepository(db), inv, aSvc, db)
	return svc, db
}

func stock(t *testing.T, db *gorm.DB, productID string) int {
	t.Helper()
	var n int
	db.Raw("SELECT COALESCE((SELECT current_stock FROM product_stock WHERE product_id = ?), 0)", productID).Scan(&n)
	return n
}

func received(t *testing.T, db *gorm.DB, poID, productID string) int {
	t.Helper()
	var n int
	db.Raw("SELECT quantity_received FROM purchase_order_items WHERE purchase_order_id = ? AND product_id = ?", poID, productID).Scan(&n)
	return n
}

func newOrderedPO(t *testing.T, svc procSvc.ProcurementService) *dto.POResponse {
	t.Helper()
	ctx := context.Background()
	po, err := svc.CreatePO(ctx, "staff-1", &dto.CreatePORequest{
		SupplierID: "sup-1",
		Items: []dto.POItemRequest{
			{ProductID: "p-a", QuantityOrdered: 10, UnitCost: 200},
			{ProductID: "p-b", QuantityOrdered: 20, UnitCost: 45.5},
		},
	}, "127.0.0.1", "test")
	require.NoError(t, err)
	_, err = svc.UpdatePOStatus(ctx, "staff-1", po.ID, "ORDERED", "127.0.0.1", "test")
	require.NoError(t, err)
	return po
}

func TestCreatePurchaseOrder(t *testing.T) {
	svc, _ := newProcurementTestEnv(t)
	ctx := context.Background()

	_, err := svc.CreatePO(ctx, "staff-1", &dto.CreatePORequest{
		SupplierID: "no-such-supplier",
		Items:      []dto.POItemRequest{{ProductID: "p-a", QuantityOrdered: 1, UnitCost: 1}},
	}, "127.0.0.1", "test")
	require.Error(t, err, "unknown supplier must be rejected")

	date := "2026-12-20"
	po, err := svc.CreatePO(ctx, "staff-1", &dto.CreatePORequest{
		SupplierID:           "sup-1",
		ExpectedDeliveryDate: &date,
		Items: []dto.POItemRequest{
			{ProductID: "p-a", QuantityOrdered: 10, UnitCost: 200},
			{ProductID: "p-b", QuantityOrdered: 20, UnitCost: 45.5},
		},
	}, "127.0.0.1", "test")
	require.NoError(t, err)
	require.Equal(t, "DRAFT", po.Status)
	require.InDelta(t, 10*200+20*45.5, po.TotalAmount, 0.001)
	require.True(t, strings.HasPrefix(po.PONumber, "PO-"), po.PONumber)
	require.Len(t, po.Items, 2)

	second, err := svc.CreatePO(ctx, "staff-1", &dto.CreatePORequest{
		SupplierID: "sup-1",
		Items:      []dto.POItemRequest{{ProductID: "p-a", QuantityOrdered: 1, UnitCost: 200}},
	}, "127.0.0.1", "test")
	require.NoError(t, err)
	require.NotEqual(t, po.PONumber, second.PONumber)
}

func TestPurchaseOrderStatusRules(t *testing.T) {
	svc, _ := newProcurementTestEnv(t)
	ctx := context.Background()

	po, err := svc.CreatePO(ctx, "staff-1", &dto.CreatePORequest{
		SupplierID: "sup-1",
		Items:      []dto.POItemRequest{{ProductID: "p-a", QuantityOrdered: 2, UnitCost: 200}},
	}, "127.0.0.1", "test")
	require.NoError(t, err)

	// Goods cannot be received on a draft
	_, err = svc.CreateGoodsReceipt(ctx, "staff-1", &dto.CreateGoodsReceiptRequest{
		PurchaseOrderID: po.ID, Items: []dto.GoodsReceiptItemRequest{{ProductID: "p-a", QuantityReceived: 1}},
	}, "127.0.0.1", "test")
	require.Error(t, err)

	// Receiving statuses are set by goods receipts, not by hand
	for _, target := range []string{"COMPLETED", "PARTIALLY_RECEIVED", "SHIPPED"} {
		_, err := svc.UpdatePOStatus(ctx, "staff-1", po.ID, target, "127.0.0.1", "test")
		require.Error(t, err, "status %s must not be set directly", target)
	}

	// Cancel, then nothing more can change
	cancelled, err := svc.UpdatePOStatus(ctx, "staff-1", po.ID, "CANCELLED", "127.0.0.1", "test")
	require.NoError(t, err)
	require.Equal(t, "CANCELLED", cancelled.Status)
	_, err = svc.UpdatePOStatus(ctx, "staff-1", po.ID, "ORDERED", "127.0.0.1", "test")
	require.Error(t, err, "a cancelled PO cannot be re-opened")
	_, err = svc.CreateGoodsReceipt(ctx, "staff-1", &dto.CreateGoodsReceiptRequest{
		PurchaseOrderID: po.ID, Items: []dto.GoodsReceiptItemRequest{{ProductID: "p-a", QuantityReceived: 1}},
	}, "127.0.0.1", "test")
	require.Error(t, err, "goods cannot be received on a cancelled PO")

	_, err = svc.UpdatePOStatus(ctx, "staff-1", "no-such-po", "ORDERED", "127.0.0.1", "test")
	require.Error(t, err)
}

func TestGoodsReceiptAddsStockAndCompletesOrder(t *testing.T) {
	svc, db := newProcurementTestEnv(t)
	ctx := context.Background()
	po := newOrderedPO(t, svc)

	// Partial delivery: 4 gift boxes
	partial, err := svc.CreateGoodsReceipt(ctx, "staff-1", &dto.CreateGoodsReceiptRequest{
		PurchaseOrderID: po.ID, Notes: "First container",
		Items: []dto.GoodsReceiptItemRequest{{ProductID: "p-a", QuantityReceived: 4}},
	}, "127.0.0.1", "test")
	require.NoError(t, err)
	require.Equal(t, "PARTIALLY_RECEIVED", partial.Status)
	require.Equal(t, 9, stock(t, db, "p-a"), "5 existing + 4 received")
	require.Equal(t, 4, received(t, db, po.ID, "p-a"))

	var movements int64
	db.Table("stock_movements").Where("product_id = 'p-a' AND movement_type = 'RECEIVING' AND quantity_changed = 4").Count(&movements)
	require.Equal(t, int64(1), movements, "receipt must be recorded in the stock ledger")

	// Products with no stock row yet get one
	_, err = svc.CreateGoodsReceipt(ctx, "staff-1", &dto.CreateGoodsReceiptRequest{
		PurchaseOrderID: po.ID, Items: []dto.GoodsReceiptItemRequest{{ProductID: "p-b", QuantityReceived: 5}},
	}, "127.0.0.1", "test")
	require.NoError(t, err)
	require.Equal(t, 5, stock(t, db, "p-b"))

	// Deliver the rest: the PO completes
	done, err := svc.CreateGoodsReceipt(ctx, "staff-1", &dto.CreateGoodsReceiptRequest{
		PurchaseOrderID: po.ID,
		Items: []dto.GoodsReceiptItemRequest{
			{ProductID: "p-a", QuantityReceived: 6},
			{ProductID: "p-b", QuantityReceived: 15},
		},
	}, "127.0.0.1", "test")
	require.NoError(t, err)
	require.Equal(t, "COMPLETED", done.Status)
	require.Equal(t, 15, stock(t, db, "p-a"))
	require.Equal(t, 20, stock(t, db, "p-b"))

	var receipts int64
	db.Table("goods_receipts").Where("purchase_order_id = ?", po.ID).Count(&receipts)
	require.Equal(t, int64(3), receipts)

	// Nothing more can be received or changed on a completed PO
	_, err = svc.CreateGoodsReceipt(ctx, "staff-1", &dto.CreateGoodsReceiptRequest{
		PurchaseOrderID: po.ID, Items: []dto.GoodsReceiptItemRequest{{ProductID: "p-a", QuantityReceived: 1}},
	}, "127.0.0.1", "test")
	require.Error(t, err)
	_, err = svc.UpdatePOStatus(ctx, "staff-1", po.ID, "CANCELLED", "127.0.0.1", "test")
	require.Error(t, err)
}

func TestGoodsReceiptRejectsBadQuantitiesWithoutChangingStock(t *testing.T) {
	svc, db := newProcurementTestEnv(t)
	ctx := context.Background()
	po := newOrderedPO(t, svc)

	_, err := svc.CreateGoodsReceipt(ctx, "staff-1", &dto.CreateGoodsReceiptRequest{
		PurchaseOrderID: po.ID, Items: []dto.GoodsReceiptItemRequest{{ProductID: "p-a", QuantityReceived: 4}},
	}, "127.0.0.1", "test")
	require.NoError(t, err)

	cases := map[string][]dto.GoodsReceiptItemRequest{
		"more than remaining (6 left)": {{ProductID: "p-a", QuantityReceived: 7}},
		"duplicate lines adding up to more than remaining": {
			{ProductID: "p-a", QuantityReceived: 4}, {ProductID: "p-a", QuantityReceived: 4},
		},
		"product not on this PO": {{ProductID: "p-zzz", QuantityReceived: 1}},
		"a valid line followed by an invalid one": {
			{ProductID: "p-b", QuantityReceived: 5}, {ProductID: "p-a", QuantityReceived: 99},
		},
		"zero quantity": {{ProductID: "p-b", QuantityReceived: 0}},
	}
	for name, items := range cases {
		_, err := svc.CreateGoodsReceipt(ctx, "staff-1", &dto.CreateGoodsReceiptRequest{PurchaseOrderID: po.ID, Items: items}, "127.0.0.1", "test")
		require.Error(t, err, name)

		// The whole receipt is rolled back: no stock, quantities or receipts change
		require.Equal(t, 9, stock(t, db, "p-a"), name)
		require.Equal(t, 0, stock(t, db, "p-b"), name)
		require.Equal(t, 4, received(t, db, po.ID, "p-a"), name)
		require.Equal(t, 0, received(t, db, po.ID, "p-b"), name)
		var receipts int64
		db.Table("goods_receipts").Where("purchase_order_id = ?", po.ID).Count(&receipts)
		require.Equal(t, int64(1), receipts, name)
	}

	_, err = svc.CreateGoodsReceipt(ctx, "staff-1", &dto.CreateGoodsReceiptRequest{
		PurchaseOrderID: "no-such-po", Items: []dto.GoodsReceiptItemRequest{{ProductID: "p-a", QuantityReceived: 1}},
	}, "127.0.0.1", "test")
	require.Error(t, err)
}

func TestListPurchaseOrders(t *testing.T) {
	svc, _ := newProcurementTestEnv(t)
	ctx := context.Background()

	newOrderedPO(t, svc)
	_, err := svc.CreatePO(ctx, "staff-1", &dto.CreatePORequest{
		SupplierID: "sup-1", Items: []dto.POItemRequest{{ProductID: "p-b", QuantityOrdered: 3, UnitCost: 40}},
	}, "127.0.0.1", "test")
	require.NoError(t, err)

	all, total, err := svc.ListPOs(ctx, "", "", 1, 20)
	require.NoError(t, err)
	require.Equal(t, int64(2), total)
	require.Len(t, all, 2)

	drafts, total, err := svc.ListPOs(ctx, "DRAFT", "", 1, 20)
	require.NoError(t, err)
	require.Equal(t, int64(1), total)
	require.Equal(t, "DRAFT", drafts[0].Status)

	none, total, err := svc.ListPOs(ctx, "", "other-supplier", 1, 20)
	require.NoError(t, err)
	require.Equal(t, int64(0), total)
	require.Empty(t, none)
}
