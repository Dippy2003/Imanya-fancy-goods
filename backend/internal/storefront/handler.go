package storefront

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"

	"distribution-management/internal/catalog/dto"
	"distribution-management/internal/platform/response"

	"github.com/gin-gonic/gin"
)

// ProductLookup and CategoryLookup are the catalog calls the storefront needs.
// catalog/service.ProductService and CategoryService satisfy them.
type ProductLookup interface {
	GetPublicBySlug(ctx context.Context, slug string) (*dto.ProductPublicResponse, error)
}

type CategoryLookup interface {
	GetPublicBySlug(ctx context.Context, slug string) (*dto.CategoryResponse, error)
}

// Handler serves the built frontend (frontend/dist) from the Go server.
// Static files are served as-is; every page route gets index.html with its SEO
// tags filled in on the server.
type Handler struct {
	distDir    string
	template   string
	siteURL    string
	products   ProductLookup
	categories CategoryLookup
}

// NewHandler loads index.html from distDir. It fails if the build is missing.
func NewHandler(distDir, siteURL string, products ProductLookup, categories CategoryLookup) (*Handler, error) {
	absDir, err := filepath.Abs(distDir)
	if err != nil {
		return nil, fmt.Errorf("resolve frontend dist dir: %w", err)
	}
	tmpl, err := os.ReadFile(filepath.Join(absDir, "index.html"))
	if err != nil {
		return nil, fmt.Errorf("read frontend index.html (run `npm run build` in frontend/): %w", err)
	}
	return &Handler{
		distDir:    absDir,
		template:   string(tmpl),
		siteURL:    strings.TrimRight(siteURL, "/"),
		products:   products,
		categories: categories,
	}, nil
}

var (
	productPath  = regexp.MustCompile(`^/products/([^/]+)/?$`)
	categoryPath = regexp.MustCompile(`^/categories/([^/]+)/?$`)
)

// staticPages are the public storefront pages (keep in sync with frontend RouteSeo.tsx).
var staticPages = map[string]PageMeta{
	"/": {Title: DefaultTitle, Description: DefaultDescription},
	"/shop": {
		Title:       BuildTitle("Shop Imported Fancy Goods at Wholesale Prices"),
		Description: "Browse imported fancy goods with live stock, bulk pricing and minimum order quantities. Add to cart, check out as a guest, and confirm your order on WhatsApp.",
	},
	"/categories": {
		Title:       BuildTitle("Product Categories"),
		Description: "Explore every fancy goods category from Imanya Fancy Goods, an importer and distributor in Kandy, supplying retailers across Sri Lanka.",
	},
	"/faq": {
		Title:       BuildTitle("Frequently Asked Questions"),
		Description: "How to order, pay by bank transfer, get island-wide delivery with Farder Domestic, and track your order with Imanya Fancy Goods.",
	},
	"/shipping": {
		Title:       BuildTitle("Shipping & Delivery"),
		Description: "Island-wide delivery across Sri Lanka with Farder Domestic, usually in 2–4 days. Free delivery on orders of Rs. 25,000 or more.",
	},
	"/about": {
		Title:       BuildTitle("About Us"),
		Description: "Imanya Fancy Goods (Pvt) Ltd, founded by Shehan Shafi, imports and distributes fancy items, stationery, kitchen items and hardware tools across Sri Lanka at wholesale and retail prices. Based in Kandy.",
	},
	"/track-order": {
		Title:       BuildTitle("Track Your Order"),
		Description: "Check the status of your Imanya Fancy Goods order using your order number and phone number.",
	},
}

// privatePages are real app routes that must stay out of search results.
var privatePages = []struct {
	pattern *regexp.Regexp
	title   string
}{
	{regexp.MustCompile(`^/admin(/|$)`), "Admin"},
	{regexp.MustCompile(`^/login/?$`), "Sign In"},
	{regexp.MustCompile(`^/register/?$`), "Create an Account"},
	{regexp.MustCompile(`^/forgot-password/?$`), "Reset Your Password"},
	{regexp.MustCompile(`^/cart/?$`), "Your Cart"},
	{regexp.MustCompile(`^/checkout/?$`), "Checkout"},
	{regexp.MustCompile(`^/order-confirmation/[^/]+/?$`), "Order Confirmation"},
	{regexp.MustCompile(`^/orders/?$`), "My Orders"},
	{regexp.MustCompile(`^/membership/?$`), "My Membership"},
	{regexp.MustCompile(`^/profile/?$`), "My Profile"},
	{regexp.MustCompile(`^/customer/dashboard/?$`), "My Account"},
}

// redirects send duplicate URLs to their canonical page (mirrors App.tsx).
var redirects = map[string]string{
	"/home":     "/",
	"/products": "/shop",
}

// Serve handles every request no API route matched.
func (h *Handler) Serve(c *gin.Context) {
	reqPath := c.Request.URL.Path

	if strings.HasPrefix(reqPath, "/api/") || reqPath == "/api" {
		response.NotFound(c, "API route not found")
		return
	}
	if c.Request.Method != http.MethodGet && c.Request.Method != http.MethodHead {
		c.Status(http.StatusMethodNotAllowed)
		return
	}

	if file, ok := h.staticFile(reqPath); ok {
		if strings.HasPrefix(reqPath, "/assets/") {
			// Vite fingerprints these file names, so they can be cached forever.
			c.Header("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			c.Header("Cache-Control", "public, max-age=3600")
		}
		c.File(file)
		return
	}

	clean := path.Clean("/" + reqPath)
	if target, ok := redirects[strings.TrimRight(clean, "/")]; ok {
		if q := c.Request.URL.RawQuery; q != "" {
			target += "?" + q
		}
		c.Redirect(http.StatusMovedPermanently, target)
		return
	}

	status, meta := h.pageMeta(c, clean)
	c.Header("Cache-Control", "no-cache")
	c.Data(status, "text/html; charset=utf-8", []byte(Inject(h.template, meta)))
}

// staticFile returns the path of a file inside distDir for the request, if one exists.
// path.Clean on a rooted path removes any "..", so the result cannot escape distDir.
func (h *Handler) staticFile(reqPath string) (string, bool) {
	clean := path.Clean("/" + reqPath)
	if clean == "/" || clean == "/index.html" {
		return "", false // pages always go through meta injection
	}
	full := filepath.Join(h.distDir, filepath.FromSlash(clean))
	if !strings.HasPrefix(full, h.distDir+string(filepath.Separator)) {
		return "", false
	}
	info, err := os.Stat(full)
	if err != nil || info.IsDir() {
		return "", false
	}
	return full, true
}

func (h *Handler) abs(p string) string {
	if strings.HasPrefix(p, "http://") || strings.HasPrefix(p, "https://") {
		return p
	}
	if !strings.HasPrefix(p, "/") {
		p = "/" + p
	}
	return h.siteURL + p
}

// pageMeta picks the HTTP status and SEO tags for a page path.
func (h *Handler) pageMeta(c *gin.Context, p string) (int, PageMeta) {
	if m := productPath.FindStringSubmatch(p); m != nil {
		return h.productMeta(c, m[1])
	}
	if m := categoryPath.FindStringSubmatch(p); m != nil {
		return h.categoryMeta(c, m[1])
	}
	if meta, ok := staticPages[p]; ok {
		meta.CanonicalURL = h.abs(p)
		meta.ImageURL = h.abs(DefaultImagePath)
		meta.ImageWidth, meta.ImageHeight = 640, 640
		meta.ImageAlt = SiteName + " logo"
		return http.StatusOK, meta
	}
	for _, priv := range privatePages {
		if priv.pattern.MatchString(p) {
			return http.StatusOK, PageMeta{Title: BuildTitle(priv.title), Description: DefaultDescription, NoIndex: true}
		}
	}
	// Unknown path: the React app renders its 404 page; tell crawlers it is a 404 too.
	return http.StatusNotFound, PageMeta{Title: BuildTitle("Page Not Found"), Description: DefaultDescription, NoIndex: true}
}

func notFoundMeta(what string) PageMeta {
	return PageMeta{Title: BuildTitle(what + " Not Found"), Description: DefaultDescription, NoIndex: true}
}

func (h *Handler) productMeta(c *gin.Context, slug string) (int, PageMeta) {
	p, err := h.products.GetPublicBySlug(c.Request.Context(), slug)
	if err != nil || p == nil {
		return http.StatusNotFound, notFoundMeta("Product")
	}

	url := h.abs("/products/" + p.Slug)
	meta := PageMeta{
		Title:        BuildTitle(fmt.Sprintf("%s – %s", p.Name, p.CategoryName)),
		Description:  ProductDescription(p),
		CanonicalURL: url,
		Type:         "product",
	}
	if img := PrimaryImage(p); img != nil {
		meta.ImageURL = h.abs(img.ImageURL)
		meta.ImageAlt = p.Name
		if img.AltText != "" {
			meta.ImageAlt = img.AltText
		}
	} else {
		meta.ImageURL = h.abs(DefaultImagePath)
		meta.ImageWidth, meta.ImageHeight = 640, 640
		meta.ImageAlt = SiteName + " logo"
	}

	categoryURL := h.abs("/shop")
	if p.CategorySlug != "" {
		categoryURL = h.abs("/categories/" + p.CategorySlug)
	}
	meta.StructuredData = []JSONLD{
		{ID: "product", Data: h.productJSONLD(p, url)},
		{ID: "breadcrumb", Data: breadcrumb([][2]string{
			{"Home", h.abs("/")},
			{"Shop", h.abs("/shop")},
			{p.CategoryName, categoryURL},
			{p.Name, url},
		})},
	}
	return http.StatusOK, meta
}

func (h *Handler) categoryMeta(c *gin.Context, slug string) (int, PageMeta) {
	cat, err := h.categories.GetPublicBySlug(c.Request.Context(), slug)
	if err != nil || cat == nil {
		return http.StatusNotFound, notFoundMeta("Category")
	}

	base := "/categories/" + cat.Slug
	canonical := h.abs(base)
	title := BuildTitle(cat.Name + " – Wholesale & Retail")
	if page, _ := strconv.Atoi(c.Query("page")); page > 1 {
		canonical = h.abs(fmt.Sprintf("%s?page=%d", base, page))
		title = BuildTitle(fmt.Sprintf("%s – Page %d", cat.Name, page))
	}

	collection := map[string]any{
		"@context": "https://schema.org",
		"@type":    "CollectionPage",
		"name":     cat.Name,
		"url":      h.abs(base),
		"isPartOf": map[string]any{"@id": h.siteURL + "/#website"},
	}
	if cat.Description != "" {
		collection["description"] = cat.Description
	}

	return http.StatusOK, PageMeta{
		Title:        title,
		Description:  CategoryDescription(cat),
		CanonicalURL: canonical,
		ImageURL:     h.abs(DefaultImagePath),
		ImageWidth:   640,
		ImageHeight:  640,
		ImageAlt:     SiteName + " logo",
		StructuredData: []JSONLD{
			{ID: "category", Data: collection},
			{ID: "breadcrumb", Data: breadcrumb([][2]string{
				{"Home", h.abs("/")},
				{"Categories", h.abs("/categories")},
				{cat.Name, h.abs(base)},
			})},
		},
	}
}

// productJSONLD mirrors productJsonLd() in frontend/src/seo/structuredData.ts.
func (h *Handler) productJSONLD(p *dto.ProductPublicResponse, url string) map[string]any {
	offer := map[string]any{
		"@type":         "Offer",
		"url":           url,
		"priceCurrency": "LKR",
		"price":         fmt.Sprintf("%.2f", EffectivePrice(p)),
		"availability":  "https://schema.org/OutOfStock",
		"itemCondition": "https://schema.org/NewCondition",
		"seller":        map[string]any{"@id": h.siteURL + "/#business"},
	}
	if p.InStock {
		offer["availability"] = "https://schema.org/InStock"
	}
	if q := minQty(p); q > 1 {
		offer["eligibleQuantity"] = map[string]any{"@type": "QuantitativeValue", "minValue": q, "unitText": p.UnitOfMeasure}
	}
	if p.IsDiscountActive && p.DiscountEndDate != nil {
		offer["priceValidUntil"] = p.DiscountEndDate.Format("2006-01-02")
	}

	data := map[string]any{
		"@context": "https://schema.org",
		"@type":    "Product",
		"@id":      url + "#product",
		"name":     p.Name,
		"sku":      p.SKU,
		"url":      url,
		"category": p.CategoryName,
		"offers":   offer,
	}
	if p.Description != "" {
		data["description"] = Truncate(p.Description, 5000)
	}
	if len(p.Images) > 0 {
		images := make([]string, 0, len(p.Images))
		for _, img := range p.Images {
			images = append(images, h.abs(img.ImageURL))
		}
		data["image"] = images
	}
	return data
}

func breadcrumb(items [][2]string) map[string]any {
	list := make([]map[string]any, 0, len(items))
	for i, it := range items {
		list = append(list, map[string]any{"@type": "ListItem", "position": i + 1, "name": it[0], "item": it[1]})
	}
	return map[string]any{"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": list}
}
