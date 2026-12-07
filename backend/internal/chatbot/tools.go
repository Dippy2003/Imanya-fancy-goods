package chatbot

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"

	catalogDTO "distribution-management/internal/catalog/dto"
	catalogRepo "distribution-management/internal/catalog/repository"
	loyaltyDTO "distribution-management/internal/loyalty/dto"
	orderDTO "distribution-management/internal/orders/dto"
)

// The shop data the assistant can read. Each is a subset of an existing service, so the
// assistant sees exactly what the public storefront shows and nothing more.
type ProductCatalog interface {
	ListPublic(ctx context.Context, filter catalogRepo.ProductFilter) ([]catalogDTO.ProductPublicResponse, int64, error)
}

type CategoryCatalog interface {
	List(ctx context.Context, activeOnly bool) ([]catalogDTO.CategoryResponse, error)
}

// OrderLookup is the Track Order check: an order is returned only when the WhatsApp number matches.
type OrderLookup interface {
	GetGuestOrder(ctx context.Context, orderNumber, token, phone string) (*orderDTO.OrderResponse, error)
}

type MembershipTiers interface {
	GetSettings(ctx context.Context) (*loyaltyDTO.LoyaltySettingsResponse, error)
}

// Sources groups the shop data the tools read.
type Sources struct {
	Products   ProductCatalog
	Categories CategoryCatalog
	Orders     OrderLookup
	Membership MembershipTiers
}

const maxSearchResults = 8

// toolSpec describes one tool in a provider-neutral way; claude.go and groq.go turn it into
// each API's format.
type toolSpec struct {
	Name        string
	Description string
	Properties  map[string]any
	Required    []string
}

func toolSpecs() []toolSpec {
	return []toolSpec{
		{
			Name:        "search_products",
			Description: "Search the shop's live catalogue. Returns up to 8 products with price, active discount, stock, minimum order quantity and a link. Use it for any question about products, prices, discounts or stock. Search with one or two short keywords in English, such as 'hair clip', 'slide' or a product code; leave query empty to list products in a category. If nothing is found, try another word for the same thing before saying the shop doesn't have it.",
			Properties: map[string]any{
				"query":       map[string]any{"type": "string", "description": "Keywords or product code (SKU). Empty string to browse a category."},
				"category_id": map[string]any{"type": "integer", "description": "Category id from list_categories, or 0 for all categories."},
			},
			Required: []string{"query", "category_id"},
		},
		{
			Name:        "list_categories",
			Description: "List the shop's product categories with their ids and links.",
			Properties:  map[string]any{},
			Required:    []string{},
		},
		{
			Name:        "get_order_status",
			Description: "Look up one order. Needs the order number and the WhatsApp number used when ordering; the order is returned only if both match. Returns order and payment status, items, total and courier tracking details.",
			Properties: map[string]any{
				"order_number":    map[string]any{"type": "string", "description": "Order number, for example ORD-20261207-a3f9c1."},
				"whatsapp_number": map[string]any{"type": "string", "description": "The WhatsApp number used for the order, as the customer typed it."},
			},
			Required: []string{"order_number", "whatsapp_number"},
		},
		{
			Name:        "get_membership_tiers",
			Description: "Get the membership tiers and the total spend needed for each.",
			Properties:  map[string]any{},
			Required:    []string{},
		},
	}
}

// schema returns the JSON Schema for a tool's input.
func (t toolSpec) schema() map[string]any {
	return map[string]any{
		"type":                 "object",
		"properties":           t.Properties,
		"required":             t.Required,
		"additionalProperties": false,
	}
}

// runTool executes one tool call and returns its result as JSON text. An error is shown to
// the model as a failed tool result, so its message must be safe for customers to see.
func (s Sources) runTool(ctx context.Context, siteURL string, turn *turnState, name string, rawInput []byte) (string, error) {
	switch name {
	case "search_products":
		var in struct {
			Query      string `json:"query"`
			CategoryID int    `json:"category_id"`
		}
		if err := json.Unmarshal(rawInput, &in); err != nil {
			return "", errors.New("invalid input")
		}
		return s.searchProducts(ctx, siteURL, turn, in.Query, in.CategoryID)
	case "list_categories":
		return s.listCategories(ctx, siteURL)
	case "get_order_status":
		var in struct {
			OrderNumber    string `json:"order_number"`
			WhatsAppNumber string `json:"whatsapp_number"`
		}
		if err := json.Unmarshal(rawInput, &in); err != nil {
			return "", errors.New("invalid input")
		}
		return s.orderStatus(ctx, in.OrderNumber, in.WhatsAppNumber)
	case "get_membership_tiers":
		return s.membershipTiers(ctx)
	default:
		return "", fmt.Errorf("unknown tool %q", name)
	}
}

type productResult struct {
	Name             string  `json:"name"`
	SKU              string  `json:"sku"`
	Category         string  `json:"category"`
	Unit             string  `json:"unit"`
	Price            float64 `json:"price"`
	DiscountedPrice  float64 `json:"discounted_price,omitempty"`
	DiscountPercent  float64 `json:"discount_percent,omitempty"`
	DiscountEnds     string  `json:"discount_ends,omitempty"`
	MinOrderQuantity int     `json:"min_order_quantity"`
	InStock          bool    `json:"in_stock"`
	AvailableStock   int     `json:"available_stock"`
	Description      string  `json:"description,omitempty"`
	Link             string  `json:"link"`
}

func (s Sources) searchProducts(ctx context.Context, siteURL string, turn *turnState, query string, categoryID int) (string, error) {
	query = strings.TrimSpace(query)
	if utf8.RuneCountInString(query) > 100 {
		query = string([]rune(query)[:100])
	}
	if categoryID < 0 {
		categoryID = 0
	}
	// The catalogue search matches text inside product names, so "slides" misses "SLIDE ...".
	// Try the words in singular form, then each word alone, until something is found.
	var (
		products []catalogDTO.ProductPublicResponse
		total    int64
		usedTerm string
	)
	for _, term := range searchTerms(query) {
		found, n, err := s.Products.ListPublic(ctx, catalogRepo.ProductFilter{
			Search:     term,
			CategoryID: categoryID,
			ActiveOnly: true,
			Limit:      maxSearchResults,
		})
		if err != nil {
			return "", errors.New("the catalogue could not be searched right now")
		}
		if len(found) > 0 || term == "" {
			products, total, usedTerm = found, n, term
			break
		}
	}

	results := make([]productResult, 0, len(products))
	for _, p := range products {
		r := productResult{
			Name:             p.Name,
			SKU:              p.SKU,
			Category:         p.CategoryName,
			Unit:             p.UnitOfMeasure,
			Price:            p.SellingPrice,
			MinOrderQuantity: p.MinOrderQuantity,
			InStock:          p.InStock,
			AvailableStock:   p.AvailableStock,
			Description:      truncate(p.Description, 300),
			Link:             siteURL + "/products/" + p.Slug,
		}
		if p.IsDiscountActive {
			r.DiscountedPrice = p.DiscountedPrice
			r.DiscountPercent = p.DiscountPercent
			if p.DiscountEndDate != nil {
				r.DiscountEnds = p.DiscountEndDate.Format("2 January 2006")
			}
		}
		results = append(results, r)
		turn.addCard(ProductCard{
			Name:             p.Name,
			Link:             "/products/" + p.Slug,
			ImageURL:         primaryImage(p.Images),
			Price:            p.SellingPrice,
			DiscountedPrice:  r.DiscountedPrice,
			MinOrderQuantity: p.MinOrderQuantity,
			InStock:          p.InStock,
		})
	}
	out := map[string]any{"total_matches": total, "products": results}
	if usedTerm != query {
		out["matched_search"] = usedTerm
	}
	return toJSON(out)
}

func (s Sources) listCategories(ctx context.Context, siteURL string) (string, error) {
	categories, err := s.Categories.List(ctx, true)
	if err != nil {
		return "", errors.New("categories could not be loaded right now")
	}
	type categoryResult struct {
		ID   int    `json:"id"`
		Name string `json:"name"`
		Link string `json:"link"`
	}
	out := make([]categoryResult, 0, len(categories))
	for _, c := range categories {
		out = append(out, categoryResult{ID: c.ID, Name: c.Name, Link: siteURL + "/categories/" + c.Slug})
	}
	return toJSON(map[string]any{"categories": out})
}

func (s Sources) orderStatus(ctx context.Context, orderNumber, phone string) (string, error) {
	orderNumber = strings.ToUpper(strings.TrimSpace(orderNumber))
	if strings.HasPrefix(orderNumber, "ORD-") {
		// Order numbers end in lower-case hex, e.g. ORD-20261207-a3f9c1.
		orderNumber = "ORD-" + strings.ToLower(orderNumber[4:])
	}
	if orderNumber == "" || strings.TrimSpace(phone) == "" {
		return "", errors.New("both the order number and the WhatsApp number are needed")
	}
	o, err := s.Orders.GetGuestOrder(ctx, orderNumber, "", phone)
	if err != nil || o == nil {
		// Same answer for an unknown order and a wrong number, so the tool can't be used to probe orders.
		return "", errors.New("no order matches that order number and WhatsApp number")
	}

	type itemResult struct {
		Name      string  `json:"name"`
		Quantity  int     `json:"quantity"`
		UnitPrice float64 `json:"unit_price"`
		Subtotal  float64 `json:"subtotal"`
	}
	items := make([]itemResult, 0, len(o.Items))
	for _, it := range o.Items {
		items = append(items, itemResult{Name: it.ProductName, Quantity: it.Quantity, UnitPrice: it.UnitPrice, Subtotal: it.Subtotal})
	}

	result := map[string]any{
		"order_number":   o.OrderNumber,
		"placed_on":      o.CreatedAt.Format("2 January 2006"),
		"status":         o.Status,
		"payment_status": o.PaymentStatus,
		"total":          o.TotalAmount,
		"items":          items,
	}
	if o.PaymentStatus == "PAYMENT_REJECTED" && o.PaymentNotes != "" {
		result["payment_rejection_reason"] = o.PaymentNotes
	}
	if o.CourierName != "" {
		result["courier"] = o.CourierName
	}
	if o.TrackingNumber != "" {
		result["tracking_number"] = o.TrackingNumber
	}
	if o.TrackingURL != "" {
		result["tracking_link"] = o.TrackingURL
	}
	if o.ShippingNotes != "" {
		result["shipping_notes"] = o.ShippingNotes
	}
	if o.ShippedAt != nil {
		result["shipped_on"] = o.ShippedAt.Format("2 January 2006")
	}
	return toJSON(result)
}

func (s Sources) membershipTiers(ctx context.Context) (string, error) {
	settings, err := s.Membership.GetSettings(ctx)
	if err != nil || settings == nil {
		return "", errors.New("membership tiers could not be loaded right now")
	}
	type tierResult struct {
		Tier     string  `json:"tier"`
		MinSpend float64 `json:"min_total_spend"`
	}
	out := make([]tierResult, 0, len(settings.Tiers))
	for _, t := range settings.Tiers {
		out = append(out, tierResult{Tier: t.TierName, MinSpend: t.MinSpend})
	}
	return toJSON(map[string]any{"tiers": out, "currency": "LKR"})
}

// searchTerms lists what to search for, in order: the query as given, its words in singular
// form, then each of those words alone (3 letters or more).
func searchTerms(query string) []string {
	terms := []string{query}
	if query == "" {
		return terms
	}
	words := strings.Fields(strings.ToLower(query))
	for i, w := range words {
		words[i] = singular(w)
	}
	terms = append(terms, strings.Join(words, " "))
	if len(words) > 1 {
		for _, w := range words {
			if utf8.RuneCountInString(w) >= 3 {
				terms = append(terms, w)
			}
		}
	}
	// Drop repeats, keeping the order.
	seen := map[string]bool{}
	out := terms[:0]
	for _, t := range terms {
		if key := strings.ToLower(t); !seen[key] {
			seen[key] = true
			out = append(out, t)
		}
	}
	return out
}

// singular turns a simple English plural into its singular: slides -> slide, boxes -> box,
// accessories -> accessory. Other words are returned unchanged.
func singular(w string) string {
	switch {
	case len(w) > 4 && strings.HasSuffix(w, "ies"):
		return w[:len(w)-3] + "y"
	case len(w) > 4 && (strings.HasSuffix(w, "ches") || strings.HasSuffix(w, "shes") || strings.HasSuffix(w, "xes") || strings.HasSuffix(w, "sses")):
		return w[:len(w)-2]
	case len(w) > 3 && strings.HasSuffix(w, "s") && !strings.HasSuffix(w, "ss"):
		return w[:len(w)-1]
	}
	return w
}

func primaryImage(images []catalogDTO.ProductImageResponse) string {
	for _, img := range images {
		if img.IsPrimary {
			return img.ImageURL
		}
	}
	if len(images) > 0 {
		return images[0].ImageURL
	}
	return ""
}

func truncate(s string, max int) string {
	s = strings.TrimSpace(s)
	if utf8.RuneCountInString(s) <= max {
		return s
	}
	return string([]rune(s)[:max]) + "…"
}

func toJSON(v any) (string, error) {
	b, err := json.Marshal(v)
	if err != nil {
		return "", errors.New("internal error")
	}
	return string(b), nil
}
