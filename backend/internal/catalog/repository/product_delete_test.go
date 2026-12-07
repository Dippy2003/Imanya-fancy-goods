package repository

import (
	"context"
	"fmt"
	"testing"

	"distribution-management/internal/catalog/model"

	"github.com/glebarez/sqlite"
	"github.com/jackc/pgx/v5/pgconn"
	"gorm.io/gorm"
)

func setupDeleteDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open("file:product_delete_test?mode=memory&cache=shared&_pragma=foreign_keys(1)"), &gorm.Config{TranslateError: true})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	stmts := []string{
		`DROP TABLE IF EXISTS order_items`,
		`DROP TABLE IF EXISTS cart_items`,
		`DROP TABLE IF EXISTS products`,
		`CREATE TABLE products (
			id TEXT PRIMARY KEY,
			category_id INTEGER NOT NULL DEFAULT 1,
			sku TEXT NOT NULL UNIQUE,
			name TEXT NOT NULL,
			slug TEXT NOT NULL UNIQUE,
			description TEXT,
			unit_of_measure TEXT NOT NULL DEFAULT 'UNIT',
			selling_price REAL NOT NULL DEFAULT 0,
			cost_price REAL NOT NULL DEFAULT 0,
			min_order_quantity INTEGER NOT NULL DEFAULT 1,
			is_discount_enabled BOOLEAN NOT NULL DEFAULT 0,
			discount_percent REAL NOT NULL DEFAULT 0,
			discount_start_date DATETIME,
			discount_end_date DATETIME,
			is_active BOOLEAN NOT NULL DEFAULT 1,
			created_at DATETIME,
			updated_at DATETIME,
			deleted_at DATETIME
		)`,
		`CREATE TABLE order_items (
			id TEXT PRIMARY KEY,
			product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT
		)`,
		`CREATE TABLE cart_items (
			id TEXT PRIMARY KEY,
			product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE
		)`,
		`INSERT INTO products (id, sku, name, slug) VALUES
			('11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'FRESH-1', 'Never ordered', 'never-ordered'),
			('22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'C001', 'Ordered before', 'ordered-before')`,
		`INSERT INTO order_items (id, product_id) VALUES ('oi-1', '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb')`,
		`INSERT INTO cart_items (id, product_id) VALUES ('ci-1', '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb')`,
	}
	for _, s := range stmts {
		if err := db.Exec(s).Error; err != nil {
			t.Fatalf("setup %q: %v", s[:20], err)
		}
	}
	return db
}

func TestDeleteRemovesProductWithoutHistory(t *testing.T) {
	db := setupDeleteDB(t)
	repo := NewProductRepository(db)

	archived, err := repo.Delete(context.Background(), "11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
	if err != nil || archived {
		t.Fatalf("expected a plain delete, got archived=%v err=%v", archived, err)
	}
	var count int64
	db.Unscoped().Model(&model.Product{}).Where("id = ?", "11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa").Count(&count)
	if count != 0 {
		t.Fatal("product without history should be removed from the table")
	}
}

func TestDeleteKeepsHistoryForOrderedProduct(t *testing.T) {
	db := setupDeleteDB(t)
	repo := NewProductRepository(db)
	id := "22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb"

	archived, err := repo.Delete(context.Background(), id)
	if err != nil || !archived {
		t.Fatalf("expected the ordered product to be kept for history, got archived=%v err=%v", archived, err)
	}

	// Hidden from normal queries
	if err := db.First(&model.Product{}, "id = ?", id).Error; err != gorm.ErrRecordNotFound {
		t.Fatalf("deleted product should not be found by normal queries, got %v", err)
	}

	// Still in the table for the order line, with its SKU and slug freed
	var p model.Product
	if err := db.Unscoped().First(&p, "id = ?", id).Error; err != nil {
		t.Fatalf("row should remain for order history: %v", err)
	}
	if !p.DeletedAt.Valid || p.IsActive || p.SKU != "C001~del-22222222" || p.Slug != "ordered-before~del-22222222" {
		t.Fatalf("row not marked deleted correctly: %+v", p)
	}

	// The SKU can be used again
	if err := db.Exec(`INSERT INTO products (id, sku, name, slug) VALUES ('33333333-cccc-4ccc-8ccc-cccccccccccc', 'C001', 'New C001', 'ordered-before')`).Error; err != nil {
		t.Fatalf("SKU and slug should be free for a new product: %v", err)
	}

	// Removed from shopping carts
	var carts int64
	db.Table("cart_items").Where("product_id = ?", id).Count(&carts)
	if carts != 0 {
		t.Fatal("deleted product should be removed from carts")
	}
}

func TestIsForeignKeyViolationRecognisesPostgresCodes(t *testing.T) {
	for _, code := range []string{"23503", "23001"} {
		if !isForeignKeyViolation(fmt.Errorf("wrapped: %w", &pgconn.PgError{Code: code})) {
			t.Fatalf("code %s should count as a blocked delete", code)
		}
	}
	if isForeignKeyViolation(&pgconn.PgError{Code: "23505"}) {
		t.Fatal("a unique violation is not a blocked delete")
	}
}
