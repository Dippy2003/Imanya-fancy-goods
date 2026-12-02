package handler

import (
	"encoding/xml"
	"net/http"
	"strings"
	"time"

	"distribution-management/internal/catalog/repository"

	"github.com/gin-gonic/gin"
)

// SitemapHandler serves /sitemap.xml listing the public storefront pages,
// every active category and every active product.
type SitemapHandler struct {
	productRepo  repository.ProductRepository
	categoryRepo repository.CategoryRepository
	siteURL      string
}

func NewSitemapHandler(productRepo repository.ProductRepository, categoryRepo repository.CategoryRepository, siteURL string) *SitemapHandler {
	return &SitemapHandler{
		productRepo:  productRepo,
		categoryRepo: categoryRepo,
		siteURL:      strings.TrimRight(siteURL, "/"),
	}
}

type sitemapURL struct {
	Loc        string `xml:"loc"`
	LastMod    string `xml:"lastmod,omitempty"`
	ChangeFreq string `xml:"changefreq,omitempty"`
	Priority   string `xml:"priority,omitempty"`
}

type sitemapURLSet struct {
	XMLName xml.Name     `xml:"urlset"`
	Xmlns   string       `xml:"xmlns,attr"`
	URLs    []sitemapURL `xml:"url"`
}

// staticPages are the indexable storefront pages (keep in sync with frontend/src/seo/RouteSeo.tsx).
var staticPages = []sitemapURL{
	{Loc: "/", ChangeFreq: "daily", Priority: "1.0"},
	{Loc: "/shop", ChangeFreq: "daily", Priority: "0.9"},
	{Loc: "/categories", ChangeFreq: "weekly", Priority: "0.7"},
	{Loc: "/faq", ChangeFreq: "monthly", Priority: "0.6"},
	{Loc: "/shipping", ChangeFreq: "monthly", Priority: "0.6"},
	{Loc: "/about", ChangeFreq: "monthly", Priority: "0.5"},
	{Loc: "/track-order", ChangeFreq: "monthly", Priority: "0.3"},
}

func formatLastMod(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.UTC().Format("2006-01-02")
}

func (h *SitemapHandler) Sitemap(c *gin.Context) {
	ctx := c.Request.Context()

	categories, err := h.categoryRepo.ListActiveSlugs(ctx)
	if err != nil {
		c.String(http.StatusInternalServerError, "failed to build sitemap")
		return
	}
	products, err := h.productRepo.ListActiveSlugs(ctx)
	if err != nil {
		c.String(http.StatusInternalServerError, "failed to build sitemap")
		return
	}

	set := sitemapURLSet{Xmlns: "http://www.sitemaps.org/schemas/sitemap/0.9"}
	for _, page := range staticPages {
		page.Loc = h.siteURL + page.Loc
		set.URLs = append(set.URLs, page)
	}
	for _, cat := range categories {
		set.URLs = append(set.URLs, sitemapURL{
			Loc:        h.siteURL + "/categories/" + cat.Slug,
			LastMod:    formatLastMod(cat.UpdatedAt),
			ChangeFreq: "weekly",
			Priority:   "0.7",
		})
	}
	for _, p := range products {
		set.URLs = append(set.URLs, sitemapURL{
			Loc:        h.siteURL + "/products/" + p.Slug,
			LastMod:    formatLastMod(p.UpdatedAt),
			ChangeFreq: "weekly",
			Priority:   "0.8",
		})
	}

	body, err := xml.MarshalIndent(set, "", "  ")
	if err != nil {
		c.String(http.StatusInternalServerError, "failed to build sitemap")
		return
	}

	c.Header("Cache-Control", "public, max-age=3600")
	c.Data(http.StatusOK, "application/xml; charset=utf-8", append([]byte(xml.Header), body...))
}
