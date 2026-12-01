package service_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"distribution-management/internal/catalog/dto"
	"distribution-management/internal/catalog/handler"
	"distribution-management/internal/catalog/repository"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/stretchr/testify/require"
)

// TestPublicSlugLookupsAndSitemap covers the SEO endpoints: product lookup by slug or UUID,
// category lookup by slug, inactive items being hidden, and sitemap.xml contents.
func TestPublicSlugLookupsAndSitemap(t *testing.T) {
	db, catSvc, prodSvc, _, _, pubHandler := setupDiscountIntegrationEnv(t)
	ctx := context.Background()

	suffix := uuid.NewString()[:8]
	actorID := uuid.NewString()

	var createdCategoryIDs []int
	var createdProductIDs []string
	t.Cleanup(func() {
		for _, pid := range createdProductIDs {
			_ = db.DB.Exec("DELETE FROM stock_movements WHERE product_id = ?", pid)
			_ = db.DB.Exec("DELETE FROM product_stock WHERE product_id = ?", pid)
			_ = db.DB.Exec("DELETE FROM product_images WHERE product_id = ?", pid)
			_ = db.DB.Exec("DELETE FROM products WHERE id = ?", pid)
		}
		for _, cid := range createdCategoryIDs {
			_ = db.DB.Exec("DELETE FROM categories WHERE id = ?", cid)
		}
	})

	active, inactive := true, false

	cat, err := catSvc.Create(ctx, actorID, &dto.CategoryRequest{Name: "SEO Test Cat " + suffix, IsActive: &active}, "127.0.0.1", "go-test")
	require.NoError(t, err)
	createdCategoryIDs = append(createdCategoryIDs, cat.ID)

	hiddenCat, err := catSvc.Create(ctx, actorID, &dto.CategoryRequest{Name: "SEO Hidden Cat " + suffix, IsActive: &inactive}, "127.0.0.1", "go-test")
	require.NoError(t, err)
	createdCategoryIDs = append(createdCategoryIDs, hiddenCat.ID)

	newProduct := func(sku, name string, isActive *bool) *dto.ProductAdminResponse {
		p, err := prodSvc.Create(ctx, actorID, &dto.CreateProductRequest{
			CategoryID:       cat.ID,
			SKU:              sku + "-" + suffix,
			Name:             name + " " + suffix,
			UnitOfMeasure:    "UNIT",
			SellingPrice:     500,
			CostPrice:        300,
			InitialStock:     10,
			MinOrderQuantity: 1,
			IsActive:         isActive,
		}, "127.0.0.1", "go-test")
		require.NoError(t, err)
		createdProductIDs = append(createdProductIDs, p.ID)
		return p
	}
	visible := newProduct("SEO-VIS", "SEO Visible Product", &active)
	hidden := newProduct("SEO-HID", "SEO Hidden Product", &inactive)
	require.NotEmpty(t, visible.Slug)

	// Regression: creating with is_active=false must persist false (GORM used to drop the zero
	// value and let the column default of true win).
	var storedProductActive, storedCategoryActive bool
	require.NoError(t, db.DB.Raw("SELECT is_active FROM products WHERE id = ?", hidden.ID).Scan(&storedProductActive).Error)
	require.NoError(t, db.DB.Raw("SELECT is_active FROM categories WHERE id = ?", hiddenCat.ID).Scan(&storedCategoryActive).Error)
	require.False(t, storedProductActive, "inactive product was stored as active")
	require.False(t, storedCategoryActive, "inactive category was stored as active")
	require.False(t, hidden.IsActive)
	require.False(t, hiddenCat.IsActive)

	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/public/products/:id", pubHandler.GetProduct)
	r.GET("/public/categories/:slug", pubHandler.GetCategory)
	sitemap := handler.NewSitemapHandler(repository.NewProductRepository(db.DB), repository.NewCategoryRepository(db.DB), "https://example.lk/")
	r.GET("/sitemap.xml", sitemap.Sitemap)

	get := func(path string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		return rec
	}
	decodeProduct := func(rec *httptest.ResponseRecorder) dto.ProductPublicResponse {
		var body struct {
			Success bool                      `json:"success"`
			Data    dto.ProductPublicResponse `json:"data"`
		}
		require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &body))
		require.True(t, body.Success)
		return body.Data
	}

	// Product by slug and by UUID return the same product, including the category slug
	bySlug := get("/public/products/" + visible.Slug)
	require.Equal(t, http.StatusOK, bySlug.Code)
	slugData := decodeProduct(bySlug)
	require.Equal(t, visible.ID, slugData.ID)
	require.Equal(t, cat.Slug, slugData.CategorySlug)

	byID := get("/public/products/" + visible.ID)
	require.Equal(t, http.StatusOK, byID.Code)
	require.Equal(t, visible.Slug, decodeProduct(byID).Slug)

	// Inactive and unknown products are not found
	require.Equal(t, http.StatusNotFound, get("/public/products/"+hidden.Slug).Code)
	require.Equal(t, http.StatusNotFound, get("/public/products/no-such-product-"+suffix).Code)

	// Category by slug; inactive category is not found
	require.Equal(t, http.StatusOK, get("/public/categories/"+cat.Slug).Code)
	require.Equal(t, http.StatusNotFound, get("/public/categories/"+hiddenCat.Slug).Code)

	// Sitemap lists the visible product and active category, never inactive ones
	sm := get("/sitemap.xml")
	require.Equal(t, http.StatusOK, sm.Code)
	require.Contains(t, sm.Header().Get("Content-Type"), "application/xml")
	body := sm.Body.String()
	require.True(t, strings.HasPrefix(body, "<?xml"))
	require.Contains(t, body, "<loc>https://example.lk/</loc>")
	require.Contains(t, body, "<loc>https://example.lk/products/"+visible.Slug+"</loc>")
	require.Contains(t, body, "<loc>https://example.lk/categories/"+cat.Slug+"</loc>")
	require.NotContains(t, body, "/products/"+hidden.Slug+"<")
	require.NotContains(t, body, "/categories/"+hiddenCat.Slug+"<")
}
