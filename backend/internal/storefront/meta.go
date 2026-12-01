// Package storefront serves the built React storefront and fills in each page's
// SEO tags on the server, so crawlers and link-preview bots that do not run
// JavaScript (WhatsApp, Facebook, most AI crawlers) see the right title,
// description, image and structured data.
package storefront

import (
	"encoding/json"
	"fmt"
	"html"
	"math"
	"strconv"
	"strings"
	"unicode/utf8"

	"distribution-management/internal/catalog/dto"
)

// Keep these in sync with frontend/src/seo/siteConfig.ts and RouteSeo.tsx.
const (
	SiteName           = "Imanya Fancy Goods"
	DefaultTitle       = "Imanya Fancy Goods | Wholesale & Retail Fancy Goods in Sri Lanka"
	DefaultDescription = "Imported fancy goods at wholesale and retail prices in Sri Lanka. Browse the catalogue, order in bulk, and confirm orders on WhatsApp with Imanya Fancy Goods, Pettah, Colombo."
	DefaultImagePath   = "/logo.jpg"

	// Markers in frontend/index.html around the per-page tags this package replaces.
	blockStart = "<!-- seo:page:start -->"
	blockEnd   = "<!-- seo:page:end -->"
)

// JSONLD is one structured-data block. ID matches the frontend JsonLd component
// (element id "jsonld-<ID>") so the client reuses the tag instead of duplicating it.
type JSONLD struct {
	ID   string
	Data map[string]any
}

// PageMeta is everything rendered between the seo:page markers.
type PageMeta struct {
	Title          string
	Description    string
	CanonicalURL   string // empty for noindex pages
	ImageURL       string
	ImageAlt       string
	ImageWidth     int
	ImageHeight    int
	Type           string // og:type
	NoIndex        bool
	StructuredData []JSONLD
}

// BuildTitle appends the site name unless the title already contains it.
func BuildTitle(title string) string {
	if title == "" {
		return DefaultTitle
	}
	if strings.Contains(title, SiteName) {
		return title
	}
	return title + " | " + SiteName
}

// Render returns the HTML tags for the page head.
func (m PageMeta) Render() string {
	esc := html.EscapeString
	var b strings.Builder
	line := func(format string, args ...any) {
		b.WriteString("    ")
		fmt.Fprintf(&b, format, args...)
		b.WriteString("\n")
	}

	ogType := m.Type
	if ogType == "" {
		ogType = "website"
	}
	robots := "index, follow, max-image-preview:large"
	if m.NoIndex {
		robots = "noindex, nofollow"
	}

	b.WriteString(blockStart + "\n")
	line(`<title>%s</title>`, esc(m.Title))
	line(`<meta name="description" content="%s" />`, esc(m.Description))
	line(`<meta name="robots" content="%s" />`, robots)
	if m.CanonicalURL != "" {
		line(`<link rel="canonical" href="%s" />`, esc(m.CanonicalURL))
		line(`<meta property="og:url" content="%s" />`, esc(m.CanonicalURL))
	}
	line(`<meta property="og:type" content="%s" />`, esc(ogType))
	line(`<meta property="og:title" content="%s" />`, esc(m.Title))
	line(`<meta property="og:description" content="%s" />`, esc(m.Description))
	if m.ImageURL != "" {
		line(`<meta property="og:image" content="%s" />`, esc(m.ImageURL))
		if m.ImageWidth > 0 && m.ImageHeight > 0 {
			line(`<meta property="og:image:width" content="%d" />`, m.ImageWidth)
			line(`<meta property="og:image:height" content="%d" />`, m.ImageHeight)
		}
		if m.ImageAlt != "" {
			line(`<meta property="og:image:alt" content="%s" />`, esc(m.ImageAlt))
		}
	}
	cardType := "summary"
	if m.Type == "product" && m.ImageURL != "" {
		cardType = "summary_large_image"
	}
	line(`<meta name="twitter:card" content="%s" />`, cardType)
	line(`<meta name="twitter:title" content="%s" />`, esc(m.Title))
	line(`<meta name="twitter:description" content="%s" />`, esc(m.Description))
	if m.ImageURL != "" {
		line(`<meta name="twitter:image" content="%s" />`, esc(m.ImageURL))
	}
	for _, block := range m.StructuredData {
		// encoding/json escapes <, > and & so the payload cannot close the script tag.
		data, err := json.Marshal(block.Data)
		if err != nil {
			continue
		}
		line(`<script type="application/ld+json" id="jsonld-%s">%s</script>`, esc(block.ID), data)
	}
	b.WriteString("    " + blockEnd)
	return b.String()
}

// Inject replaces the marked block in the index.html template with the page's tags.
// If the markers are missing (an older build), the template is returned unchanged.
func Inject(template string, m PageMeta) string {
	start := strings.Index(template, blockStart)
	end := strings.Index(template, blockEnd)
	if start < 0 || end < start {
		return template
	}
	return template[:start] + m.Render() + template[end+len(blockEnd):]
}

// --- text helpers -----------------------------------------------------------

// Truncate shortens text to at most max characters, preferring a word boundary.
func Truncate(text string, max int) string {
	clean := strings.Join(strings.Fields(text), " ")
	if utf8.RuneCountInString(clean) <= max {
		return clean
	}
	runes := []rune(clean)[:max-1]
	cut := string(runes)
	if i := strings.LastIndex(cut, " "); i > int(float64(max)*0.6) {
		cut = cut[:i]
	}
	return strings.TrimSpace(cut) + "…"
}

// FormatLKR formats a rupee amount like the storefront: "Rs. 1,250".
func FormatLKR(v float64) string {
	n := int64(math.Round(v))
	neg := n < 0
	if neg {
		n = -n
	}
	digits := strconv.FormatInt(n, 10)
	var out []byte
	for i, d := range []byte(digits) {
		if i > 0 && (len(digits)-i)%3 == 0 {
			out = append(out, ',')
		}
		out = append(out, d)
	}
	if neg {
		return "Rs. -" + string(out)
	}
	return "Rs. " + string(out)
}

// EffectivePrice is the price a customer pays right now (discounted when a discount is active).
func EffectivePrice(p *dto.ProductPublicResponse) float64 {
	if p.IsDiscountActive && p.DiscountedPrice > 0 {
		return p.DiscountedPrice
	}
	return p.SellingPrice
}

func minQty(p *dto.ProductPublicResponse) int {
	if p.MinOrderQuantity < 1 {
		return 1
	}
	return p.MinOrderQuantity
}

// ProductDescription mirrors metaDescription() in frontend/src/seo/structuredData.ts.
func ProductDescription(p *dto.ProductPublicResponse) string {
	if utf8.RuneCountInString(strings.TrimSpace(p.Description)) >= 60 {
		return Truncate(p.Description, 155)
	}
	parts := []string{
		fmt.Sprintf("%s in %s", p.Name, p.CategoryName),
		fmt.Sprintf("%s per %s", FormatLKR(EffectivePrice(p)), strings.ToLower(p.UnitOfMeasure)),
	}
	if q := minQty(p); q > 1 {
		parts = append(parts, fmt.Sprintf("minimum order %d", q))
	}
	if p.InStock {
		parts = append(parts, "in stock")
	} else {
		parts = append(parts, "currently out of stock")
	}
	return Truncate(strings.Join(parts, ", ")+". Wholesale & retail from "+SiteName+", Colombo.", 155)
}

// CategoryDescription mirrors categoryMetaDescription() in the frontend.
func CategoryDescription(c *dto.CategoryResponse) string {
	if utf8.RuneCountInString(strings.TrimSpace(c.Description)) >= 60 {
		return Truncate(c.Description, 155)
	}
	return Truncate(fmt.Sprintf(
		"Shop %s from %s: imported fancy goods at wholesale and retail prices, with live stock and WhatsApp ordering across Sri Lanka.",
		c.Name, SiteName), 155)
}

// PrimaryImage returns the primary product image path, or the first one.
func PrimaryImage(p *dto.ProductPublicResponse) *dto.ProductImageResponse {
	for i := range p.Images {
		if p.Images[i].IsPrimary {
			return &p.Images[i]
		}
	}
	if len(p.Images) > 0 {
		return &p.Images[0]
	}
	return nil
}
