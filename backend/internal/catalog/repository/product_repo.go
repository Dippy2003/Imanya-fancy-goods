package repository

import (
	"context"
	"errors"
	"strings"
	"time"

	"distribution-management/internal/catalog/model"

	"github.com/jackc/pgx/v5/pgconn"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type ProductFilter struct {
	CategoryID int
	Search     string
	ActiveOnly bool
	Limit      int
	Offset     int
}

// SitemapEntry is the minimal data needed to list a public page in sitemap.xml.
type SitemapEntry struct {
	Slug      string
	UpdatedAt time.Time
}

type ProductRepository interface {
	GetByID(ctx context.Context, id string) (*model.Product, error)
	GetBySKU(ctx context.Context, sku string) (*model.Product, error)
	GetBySlug(ctx context.Context, slug string) (*model.Product, error)
	Create(ctx context.Context, tx *gorm.DB, product *model.Product) error
	Update(ctx context.Context, tx *gorm.DB, product *model.Product) error
	// Delete removes the product. When orders, stock movements or purchase orders still point at it,
	// it is marked deleted instead (archived == true) so that history stays intact.
	Delete(ctx context.Context, id string) (archived bool, err error)
	List(ctx context.Context, filter ProductFilter) ([]model.Product, int64, error)
	AddImage(ctx context.Context, image *model.ProductImage) error
	DeleteImage(ctx context.Context, imageID string) error
	ListActiveSlugs(ctx context.Context) ([]SitemapEntry, error)
}

type productRepository struct {
	db *gorm.DB
}

func NewProductRepository(db *gorm.DB) ProductRepository {
	return &productRepository{db: db}
}

func (r *productRepository) GetByID(ctx context.Context, id string) (*model.Product, error) {
	var p model.Product
	err := r.db.WithContext(ctx).
		Preload("Category").
		Preload("Images", func(db *gorm.DB) *gorm.DB {
			return db.Order("sort_order ASC, is_primary DESC")
		}).
		Preload("Stock").
		Where("id = ?", id).
		First(&p).Error
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (r *productRepository) GetBySKU(ctx context.Context, sku string) (*model.Product, error) {
	var p model.Product
	err := r.db.WithContext(ctx).Where("sku = ?", sku).First(&p).Error
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (r *productRepository) GetBySlug(ctx context.Context, slug string) (*model.Product, error) {
	var p model.Product
	err := r.db.WithContext(ctx).
		Preload("Category").
		Preload("Images", func(db *gorm.DB) *gorm.DB {
			return db.Order("sort_order ASC, is_primary DESC")
		}).
		Preload("Stock").
		Where("slug = ?", slug).
		First(&p).Error
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (r *productRepository) Create(ctx context.Context, tx *gorm.DB, product *model.Product) error {
	db := r.db
	if tx != nil {
		db = tx
	}
	return db.WithContext(ctx).Create(product).Error
}

func (r *productRepository) Update(ctx context.Context, tx *gorm.DB, product *model.Product) error {
	db := r.db
	if tx != nil {
		db = tx
	}
	return db.WithContext(ctx).Omit(clause.Associations).Save(product).Error
}

func (r *productRepository) Delete(ctx context.Context, id string) (bool, error) {
	// Images, stock and cart lines are removed with the product (ON DELETE CASCADE).
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		return tx.Unscoped().Delete(&model.Product{}, "id = ?", id).Error
	})
	if err == nil {
		return false, nil
	}
	if !isForeignKeyViolation(err) {
		return false, err
	}

	// Orders, stock movements or purchase orders still reference it: keep the row for that history,
	// hide it everywhere and free its SKU and slug so they can be used for a new product.
	suffix := "~del-" + id[:8]
	err = r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec(`
			UPDATE products
			SET is_active = false,
			    sku = SUBSTR(sku, 1, ?) || ?,
			    slug = SUBSTR(slug, 1, ?) || ?,
			    deleted_at = CURRENT_TIMESTAMP,
			    updated_at = CURRENT_TIMESTAMP
			WHERE id = ? AND deleted_at IS NULL`,
			64-len(suffix), suffix, 280-len(suffix), suffix, id).Error; err != nil {
			return err
		}
		return tx.Exec(`DELETE FROM cart_items WHERE product_id = ?`, id).Error
	})
	return err == nil, err
}

func isForeignKeyViolation(err error) bool {
	if errors.Is(err, gorm.ErrForeignKeyViolated) {
		return true
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		// 23503 = foreign_key_violation (NO ACTION), 23001 = restrict_violation (ON DELETE RESTRICT)
		return pgErr.Code == "23503" || pgErr.Code == "23001"
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "foreign key constraint")
}

func (r *productRepository) List(ctx context.Context, filter ProductFilter) ([]model.Product, int64, error) {
	var products []model.Product
	var total int64

	query := r.db.WithContext(ctx).Model(&model.Product{})

	if filter.ActiveOnly {
		query = query.Where("is_active = ?", true)
	}
	if filter.CategoryID > 0 {
		query = query.Where("category_id = ?", filter.CategoryID)
	}
	if filter.Search != "" {
		s := "%" + filter.Search + "%"
		query = query.Where("name ILIKE ? OR sku ILIKE ? OR description ILIKE ?", s, s, s)
	}

	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	err := query.
		Preload("Category").
		Preload("Images", func(db *gorm.DB) *gorm.DB {
			return db.Order("sort_order ASC, is_primary DESC")
		}).
		Preload("Stock").
		Order("created_at DESC").
		Limit(filter.Limit).
		Offset(filter.Offset).
		Find(&products).Error

	return products, total, err
}

func (r *productRepository) AddImage(ctx context.Context, image *model.ProductImage) error {
	return r.db.WithContext(ctx).Create(image).Error
}

func (r *productRepository) DeleteImage(ctx context.Context, imageID string) error {
	return r.db.WithContext(ctx).Delete(&model.ProductImage{}, "id = ?", imageID).Error
}

// ListActiveSlugs returns active products in active categories, for the sitemap.
func (r *productRepository) ListActiveSlugs(ctx context.Context) ([]SitemapEntry, error) {
	var entries []SitemapEntry
	err := r.db.WithContext(ctx).
		Table("products").
		Select("products.slug, products.updated_at").
		Joins("JOIN categories ON categories.id = products.category_id").
		Where("products.is_active = ? AND categories.is_active = ? AND products.deleted_at IS NULL", true, true).
		Order("products.updated_at DESC").
		Scan(&entries).Error
	return entries, err
}
