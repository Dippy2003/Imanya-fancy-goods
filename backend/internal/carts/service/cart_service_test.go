package service

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"distribution-management/internal/carts/dto"
	"distribution-management/internal/carts/model"
	catalogModel "distribution-management/internal/catalog/model"
	catalogRepo "distribution-management/internal/catalog/repository"
	invDto "distribution-management/internal/inventory/dto"
	invModel "distribution-management/internal/inventory/model"
	invService "distribution-management/internal/inventory/service"

	"gorm.io/gorm"
)

type memCartRepo struct {
	carts map[string]*model.Cart
	items map[string]*model.CartItem
	seq   int
}

func newMemCartRepo() *memCartRepo {
	return &memCartRepo{
		carts: make(map[string]*model.Cart),
		items: make(map[string]*model.CartItem),
	}
}

func (r *memCartRepo) GetBySessionOrCustomer(_ context.Context, sessionID string, customerID *string) (*model.Cart, error) {
	for _, c := range r.carts {
		if customerID != nil && *customerID != "" && c.CustomerID != nil && *c.CustomerID == *customerID {
			return r.hydrateCart(c), nil
		}
	}
	for _, c := range r.carts {
		if sessionID != "" && c.SessionID == sessionID {
			return r.hydrateCart(c), nil
		}
	}
	return nil, gorm.ErrRecordNotFound
}

func (r *memCartRepo) GetByID(_ context.Context, id string) (*model.Cart, error) {
	c, ok := r.carts[id]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	return r.hydrateCart(c), nil
}

func (r *memCartRepo) hydrateCart(c *model.Cart) *model.Cart {
	clone := *c
	clone.Items = nil
	for _, it := range r.items {
		if it.CartID == c.ID {
			clone.Items = append(clone.Items, *it)
		}
	}
	return &clone
}

func (r *memCartRepo) Create(_ context.Context, cart *model.Cart) error {
	r.seq++
	cart.ID = fmt.Sprintf("cart-%d", r.seq)
	cp := *cart
	r.carts[cart.ID] = &cp
	return nil
}

func (r *memCartRepo) AddItem(_ context.Context, item *model.CartItem) error {
	r.seq++
	item.ID = fmt.Sprintf("item-%d", r.seq)
	cp := *item
	r.items[item.ID] = &cp
	return nil
}

func (r *memCartRepo) GetItem(_ context.Context, cartID, productID string) (*model.CartItem, error) {
	for _, it := range r.items {
		if it.CartID == cartID && it.ProductID == productID {
			cp := *it
			return &cp, nil
		}
	}
	return nil, gorm.ErrRecordNotFound
}

func (r *memCartRepo) GetItemByID(_ context.Context, itemID string) (*model.CartItem, error) {
	it, ok := r.items[itemID]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	cp := *it
	return &cp, nil
}

func (r *memCartRepo) UpdateItem(_ context.Context, item *model.CartItem) error {
	cp := *item
	r.items[item.ID] = &cp
	return nil
}

func (r *memCartRepo) DeleteItem(_ context.Context, itemID string) error {
	delete(r.items, itemID)
	return nil
}

func (r *memCartRepo) ClearCart(_ context.Context, _ *gorm.DB, cartID string) error {
	for id, it := range r.items {
		if it.CartID == cartID {
			delete(r.items, id)
		}
	}
	return nil
}

type stubProductRepo struct {
	catalogRepo.ProductRepository
	products map[string]*catalogModel.Product
}

func (s *stubProductRepo) GetByID(_ context.Context, id string) (*catalogModel.Product, error) {
	p, ok := s.products[id]
	if !ok {
		return nil, errors.New("product not found")
	}
	return p, nil
}

type stubInvService struct {
	invService.InventoryService
	stocks map[string]*invModel.ProductStock
}

func (s *stubInvService) GetStock(_ context.Context, productID string) (*invModel.ProductStock, error) {
	st, ok := s.stocks[productID]
	if !ok {
		return nil, errors.New("stock not found")
	}
	return st, nil
}

// Keep unused import check satisfied cleanly
var _ = (*invDto.StockAdjustmentRequest)(nil)

func setupCartServiceTest() (CartService, *memCartRepo) {
	repo := newMemCartRepo()
	prodA := &catalogModel.Product{
		ID:               "prod-a",
		Name:             "Gold Hair Clips",
		SKU:              "SKU-A",
		SellingPrice:      100,
		DiscountPercent:   10, // effective price = 90
		IsDiscountEnabled: true,
		MinOrderQuantity: 2,
		IsActive:         true,
		Stock:            &invModel.ProductStock{ProductID: "prod-a", CurrentStock: 20},
	}
	prodB := &catalogModel.Product{
		ID:               "prod-b",
		Name:             "Pearl Bracelet",
		SKU:              "SKU-B",
		SellingPrice:     250,
		MinOrderQuantity: 3,
		IsActive:         true,
		Stock:            &invModel.ProductStock{ProductID: "prod-b", CurrentStock: 10},
	}
	prodC := &catalogModel.Product{
		ID:               "prod-c",
		Name:             "Velvet Scrunchie",
		SKU:              "SKU-C",
		SellingPrice:     50,
		MinOrderQuantity: 1,
		IsActive:         true,
		Stock:            &invModel.ProductStock{ProductID: "prod-c", CurrentStock: 5},
	}

	// Attach product pointers inside memCartRepo on AddItem/UpdateItem via GetByID hydration helper:
	// Instead, wrap memCartRepo? Better: test AddItem/UpdateItem directly using hydrate with products map.
	pRepo := &stubProductRepo{products: map[string]*catalogModel.Product{
		"prod-a": prodA,
		"prod-b": prodB,
		"prod-c": prodC,
	}}
	iSvc := &stubInvService{stocks: map[string]*invModel.ProductStock{
		"prod-a": prodA.Stock,
		"prod-b": prodB.Stock,
		"prod-c": prodC.Stock,
	}}

	svc := NewCartService(&hydratedCartRepo{memCartRepo: repo, products: pRepo.products}, pRepo, iSvc)
	return svc, repo
}

type hydratedCartRepo struct {
	*memCartRepo
	products map[string]*catalogModel.Product
}

func (h *hydratedCartRepo) AddItem(ctx context.Context, item *model.CartItem) error {
	if p, ok := h.products[item.ProductID]; ok {
		item.Product = *p
	}
	return h.memCartRepo.AddItem(ctx, item)
}

func (h *hydratedCartRepo) UpdateItem(ctx context.Context, item *model.CartItem) error {
	if p, ok := h.products[item.ProductID]; ok {
		item.Product = *p
	}
	return h.memCartRepo.UpdateItem(ctx, item)
}

func TestMultiProductCartAddUpdateRemoveAndValidation(t *testing.T) {
	ctx := context.Background()
	svc, _ := setupCartServiceTest()
	sessionID := "sess-multi-1"

	// 1. Add Product A, B, C sequentially
	if _, err := svc.AddItem(ctx, sessionID, nil, &dto.AddToCartRequest{ProductID: "prod-a", Quantity: 2}); err != nil {
		t.Fatalf("add prod-a: %v", err)
	}
	if _, err := svc.AddItem(ctx, sessionID, nil, &dto.AddToCartRequest{ProductID: "prod-b", Quantity: 3}); err != nil {
		t.Fatalf("add prod-b: %v", err)
	}
	cart, err := svc.AddItem(ctx, sessionID, nil, &dto.AddToCartRequest{ProductID: "prod-c", Quantity: 1})
	if err != nil {
		t.Fatalf("add prod-c: %v", err)
	}
	if len(cart.Items) != 3 {
		t.Fatalf("expected 3 distinct cart items, got %d", len(cart.Items))
	}
	if cart.TotalItems != 6 {
		t.Fatalf("expected total_items=6, got %d", cart.TotalItems)
	}
	// Product A: 2*90=180 (orig 200, savings 20); Product B: 3*250=750; Product C: 1*50=50 => Total=980, Orig=1000, Savings=20
	if cart.TotalAmount != 980 || cart.OriginalTotal != 1000 || cart.TotalSavings != 20 {
		t.Fatalf("unexpected totals: total=%.2f orig=%.2f savings=%.2f", cart.TotalAmount, cart.OriginalTotal, cart.TotalSavings)
	}

	// 2. Adding Product A again updates quantity without creating duplicate entry
	cart, err = svc.AddItem(ctx, sessionID, nil, &dto.AddToCartRequest{ProductID: "prod-a", Quantity: 2})
	if err != nil {
		t.Fatalf("re-add prod-a: %v", err)
	}
	if len(cart.Items) != 3 {
		t.Fatalf("expected still 3 items (no duplicates), got %d", len(cart.Items))
	}

	var itemA, itemB, itemC dto.CartItemResponse
	for _, it := range cart.Items {
		switch it.ProductID {
		case "prod-a":
			itemA = it
		case "prod-b":
			itemB = it
		case "prod-c":
			itemC = it
		}
	}
	if itemA.Quantity != 4 {
		t.Fatalf("expected prod-a qty=4 after re-add, got %d", itemA.Quantity)
	}

	// 3. MOQ enforcement on AddItem and UpdateItem
	if _, err := svc.AddItem(ctx, sessionID, nil, &dto.AddToCartRequest{ProductID: "prod-b", Quantity: 1}); err == nil {
		t.Fatalf("expected MOQ error when adding qty 1 for prod-b (MOQ 3)")
	}
	if _, err := svc.UpdateItem(ctx, itemB.ID, 2); err == nil {
		t.Fatalf("expected MOQ error when updating prod-b qty to 2 (MOQ 3)")
	}

	// 4. Stock enforcement on AddItem and UpdateItem
	if _, err := svc.UpdateItem(ctx, itemC.ID, 6); err == nil {
		t.Fatalf("expected stock error when updating prod-c qty to 6 (stock 5)")
	}
	if _, err := svc.AddItem(ctx, sessionID, nil, &dto.AddToCartRequest{ProductID: "prod-c", Quantity: 5}); err == nil {
		t.Fatalf("expected cumulative stock error when adding 5 more prod-c (1+5 > 5)")
	}

	// 5. Remove Product C and verify remaining items
	if err := svc.DeleteItem(ctx, itemC.ID); err != nil {
		t.Fatalf("delete prod-c: %v", err)
	}
	afterDelete, err := svc.GetCart(ctx, sessionID, nil)
	if err != nil {
		t.Fatalf("get cart after delete: %v", err)
	}
	if len(afterDelete.Items) != 2 {
		t.Fatalf("expected 2 items after deleting prod-c, got %d", len(afterDelete.Items))
	}
}
