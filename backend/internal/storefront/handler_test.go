package storefront

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"distribution-management/internal/catalog/dto"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

const testTemplate = `<!doctype html>
<html><head>
<meta property="og:site_name" content="Imanya Fancy Goods" />
<!-- seo:page:start -->
<title>Default</title>
<meta name="description" content="Default description" />
<!-- seo:page:end -->
</head><body><div id="root"></div></body></html>`

type stubProducts map[string]*dto.ProductPublicResponse

func (s stubProducts) GetPublicBySlug(_ context.Context, slug string) (*dto.ProductPublicResponse, error) {
	if p, ok := s[slug]; ok {
		return p, nil
	}
	return nil, errors.New("product not found")
}

type stubCategories map[string]*dto.CategoryResponse

func (s stubCategories) GetPublicBySlug(_ context.Context, slug string) (*dto.CategoryResponse, error) {
	if c, ok := s[slug]; ok {
		return c, nil
	}
	return nil, errors.New("category not found")
}

func setup(t *testing.T) *gin.Engine {
	t.Helper()
	dist := t.TempDir()
	require.NoError(t, os.WriteFile(filepath.Join(dist, "index.html"), []byte(testTemplate), 0o644))
	require.NoError(t, os.MkdirAll(filepath.Join(dist, "assets"), 0o755))
	require.NoError(t, os.WriteFile(filepath.Join(dist, "assets", "app-abc123.js"), []byte("console.log(1)"), 0o644))
	require.NoError(t, os.WriteFile(filepath.Join(dist, "robots.txt"), []byte("User-agent: *"), 0o644))
	// A file outside dist that must never be reachable
	require.NoError(t, os.WriteFile(filepath.Join(filepath.Dir(dist), "secret.txt"), []byte("secret"), 0o644))

	products := stubProducts{
		"red-gift-box-rgb1": {
			ID: "p1", Name: `Red Gift Box "Deluxe" <b>`, Slug: "red-gift-box-rgb1", SKU: "RGB1",
			CategoryName: "Gift Items", CategorySlug: "gift-items", UnitOfMeasure: "UNIT",
			SellingPrice: 1500, IsDiscountActive: true, DiscountedPrice: 1250, MinOrderQuantity: 12,
			InStock: true,
			Images: []dto.ProductImageResponse{
				{ImageURL: "/uploads/products/side.jpg"},
				{ImageURL: "/uploads/products/front.jpg", IsPrimary: true, AltText: "Red gift box front"},
			},
		},
	}
	categories := stubCategories{
		"gift-items": {ID: 1, Name: "Gift Items", Slug: "gift-items"},
	}

	h, err := NewHandler(dist, "https://shop.example.lk/", products, categories)
	require.NoError(t, err)

	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/api/v1/health", func(c *gin.Context) { c.String(http.StatusOK, "ok") })
	r.NoRoute(h.Serve)
	return r
}

func get(r *gin.Engine, target string) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, target, nil))
	return rec
}

var jsonLDPattern = regexp.MustCompile(`<script type="application/ld\+json" id="jsonld-([a-z]+)">(.*?)</script>`)

func structuredData(t *testing.T, body string) map[string]map[string]any {
	t.Helper()
	out := map[string]map[string]any{}
	for _, m := range jsonLDPattern.FindAllStringSubmatch(body, -1) {
		var data map[string]any
		require.NoError(t, json.Unmarshal([]byte(m[2]), &data), "invalid JSON-LD %s", m[1])
		out[m[1]] = data
	}
	return out
}

func TestProductPageGetsServerSideTags(t *testing.T) {
	rec := get(setup(t), "/products/red-gift-box-rgb1")
	require.Equal(t, http.StatusOK, rec.Code)
	body := rec.Body.String()

	// Default block replaced, site-wide tag outside the markers kept
	require.NotContains(t, body, "<title>Default</title>")
	require.Contains(t, body, `<meta property="og:site_name" content="Imanya Fancy Goods" />`)

	// Title and attributes are HTML-escaped
	require.Contains(t, body, "<title>Red Gift Box &#34;Deluxe&#34; &lt;b&gt; – Gift Items | Imanya Fancy Goods</title>")
	require.NotContains(t, body, "<b>")

	require.Contains(t, body, `<link rel="canonical" href="https://shop.example.lk/products/red-gift-box-rgb1" />`)
	require.Contains(t, body, `<meta property="og:type" content="product" />`)
	require.Contains(t, body, `<meta property="og:image" content="https://shop.example.lk/uploads/products/front.jpg" />`)
	require.Contains(t, body, `<meta property="og:image:alt" content="Red gift box front" />`)
	require.Contains(t, body, `<meta name="twitter:card" content="summary_large_image" />`)
	require.Contains(t, body, `index, follow`)
	require.Contains(t, body, "Rs. 1,250 per unit, minimum order 12, in stock")

	sd := structuredData(t, body)
	require.Equal(t, "Product", sd["product"]["@type"])
	offer := sd["product"]["offers"].(map[string]any)
	require.Equal(t, "1250.00", offer["price"])
	require.Equal(t, "LKR", offer["priceCurrency"])
	require.Equal(t, "https://schema.org/InStock", offer["availability"])
	require.Equal(t, float64(12), offer["eligibleQuantity"].(map[string]any)["minValue"])
	require.Equal(t, "BreadcrumbList", sd["breadcrumb"]["@type"])
	crumbs := sd["breadcrumb"]["itemListElement"].([]any)
	require.Equal(t, "https://shop.example.lk/categories/gift-items", crumbs[2].(map[string]any)["item"])
}

func TestMissingProductReturns404AndNoindex(t *testing.T) {
	rec := get(setup(t), "/products/does-not-exist")
	require.Equal(t, http.StatusNotFound, rec.Code)
	require.Contains(t, rec.Body.String(), `noindex, nofollow`)
	require.Contains(t, rec.Body.String(), `<div id="root"></div>`, "React app must still load to show its 404 page")
	require.NotContains(t, rec.Body.String(), `rel="canonical"`)
}

func TestCategoryPageAndPagination(t *testing.T) {
	r := setup(t)

	rec := get(r, "/categories/gift-items")
	require.Equal(t, http.StatusOK, rec.Code)
	require.Contains(t, rec.Body.String(), "<title>Gift Items – Wholesale &amp; Retail | Imanya Fancy Goods</title>")
	require.Contains(t, rec.Body.String(), `href="https://shop.example.lk/categories/gift-items"`)
	require.Equal(t, "CollectionPage", structuredData(t, rec.Body.String())["category"]["@type"])

	page2 := get(r, "/categories/gift-items?page=2")
	require.Contains(t, page2.Body.String(), `href="https://shop.example.lk/categories/gift-items?page=2"`)
	require.Contains(t, page2.Body.String(), "Gift Items – Page 2")

	require.Equal(t, http.StatusNotFound, get(r, "/categories/nope").Code)
}

func TestStaticAndPrivatePages(t *testing.T) {
	r := setup(t)

	shop := get(r, "/shop")
	require.Equal(t, http.StatusOK, shop.Code)
	require.Contains(t, shop.Body.String(), "Shop Imported Fancy Goods at Wholesale Prices | Imanya Fancy Goods")
	require.Contains(t, shop.Body.String(), `href="https://shop.example.lk/shop"`)
	require.Equal(t, "no-cache", shop.Header().Get("Cache-Control"))

	for _, p := range []string{"/faq", "/shipping", "/about"} {
		page := get(r, p)
		require.Equal(t, http.StatusOK, page.Code, p)
		require.Contains(t, page.Body.String(), `href="https://shop.example.lk`+p+`"`, p)
		require.Contains(t, page.Body.String(), "index, follow", p)
	}

	admin := get(r, "/admin/dashboard")
	require.Equal(t, http.StatusOK, admin.Code)
	require.Contains(t, admin.Body.String(), "noindex, nofollow")

	forgot := get(r, "/forgot-password")
	require.Equal(t, http.StatusOK, forgot.Code)
	require.Contains(t, forgot.Body.String(), "noindex, nofollow")

	confirm := get(r, "/order-confirmation/ORD-123")
	require.Equal(t, http.StatusOK, confirm.Code)
	require.Contains(t, confirm.Body.String(), "noindex, nofollow")

	require.Equal(t, http.StatusNotFound, get(r, "/no-such-page").Code)
}

func TestRedirectsDuplicateUrls(t *testing.T) {
	r := setup(t)
	rec := get(r, "/home")
	require.Equal(t, http.StatusMovedPermanently, rec.Code)
	require.Equal(t, "/", rec.Header().Get("Location"))

	rec = get(r, "/products?category=3")
	require.Equal(t, http.StatusMovedPermanently, rec.Code)
	require.Equal(t, "/shop?category=3", rec.Header().Get("Location"))
}

func TestStaticFilesAndSafety(t *testing.T) {
	r := setup(t)

	asset := get(r, "/assets/app-abc123.js")
	require.Equal(t, http.StatusOK, asset.Code)
	require.Equal(t, "console.log(1)", asset.Body.String())
	require.Contains(t, asset.Header().Get("Cache-Control"), "immutable")

	robots := get(r, "/robots.txt")
	require.Equal(t, http.StatusOK, robots.Code)
	require.Equal(t, "User-agent: *", robots.Body.String())

	// Path traversal never reaches files outside dist
	for _, p := range []string{"/../secret.txt", "/assets/../../secret.txt", "/%2e%2e/secret.txt"} {
		rec := get(r, p)
		require.NotEqual(t, "secret", rec.Body.String(), p)
	}

	// Unknown API routes stay JSON 404s, not the HTML app
	api := get(r, "/api/v1/nope")
	require.Equal(t, http.StatusNotFound, api.Code)
	require.Contains(t, api.Header().Get("Content-Type"), "application/json")

	// Registered API routes are untouched
	require.Equal(t, "ok", get(r, "/api/v1/health").Body.String())
}

func TestInjectWithoutMarkersLeavesTemplate(t *testing.T) {
	tmpl := "<html><head><title>x</title></head></html>"
	require.Equal(t, tmpl, Inject(tmpl, PageMeta{Title: "y"}))
}

func TestFormattingHelpers(t *testing.T) {
	require.Equal(t, "Rs. 0", FormatLKR(0))
	require.Equal(t, "Rs. 950", FormatLKR(949.6))
	require.Equal(t, "Rs. 1,250", FormatLKR(1250))
	require.Equal(t, "Rs. 1,234,567", FormatLKR(1234567))

	long := strings.Repeat("word ", 60)
	out := Truncate(long, 155)
	require.LessOrEqual(t, len([]rune(out)), 155)
	require.True(t, strings.HasSuffix(out, "…"))
	require.Equal(t, "short text", Truncate("  short   text ", 155))
}
