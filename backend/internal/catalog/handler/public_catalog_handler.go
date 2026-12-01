package handler

import (
	"net/http"
	"regexp"
	"strconv"

	"distribution-management/internal/catalog/dto"
	"distribution-management/internal/catalog/repository"
	"distribution-management/internal/catalog/service"
	"distribution-management/internal/platform/response"

	"github.com/gin-gonic/gin"
)

type PublicCatalogHandler struct {
	productService  service.ProductService
	categoryService service.CategoryService
}

func NewPublicCatalogHandler(productService service.ProductService, categoryService service.CategoryService) *PublicCatalogHandler {
	return &PublicCatalogHandler{
		productService:  productService,
		categoryService: categoryService,
	}
}

func (h *PublicCatalogHandler) ListCategories(c *gin.Context) {
	categories, err := h.categoryService.List(c.Request.Context(), true) // active only
	if err != nil {
		response.InternalServerError(c, "Failed to load categories")
		return
	}
	response.Success(c, http.StatusOK, categories)
}

func (h *PublicCatalogHandler) ListProducts(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "24"))
	categoryID, _ := strconv.Atoi(c.Query("category_id"))
	search := c.Query("search")

	filter := repository.ProductFilter{
		CategoryID: categoryID,
		Search:     search,
		ActiveOnly: true,
		Limit:      limit,
		Offset:     (page - 1) * limit,
	}

	products, total, err := h.productService.ListPublic(c.Request.Context(), filter)
	if err != nil {
		response.InternalServerError(c, "Failed to load products")
		return
	}

	totalPages := int((total + int64(limit) - 1) / int64(limit))
	meta := response.PaginationMeta{
		CurrentPage: page,
		PerPage:     limit,
		TotalItems:  total,
		TotalPages:  totalPages,
	}

	c.Header("Cache-Control", "no-store, no-cache, must-revalidate")
	c.Header("Pragma", "no-cache")
	response.SuccessWithMeta(c, http.StatusOK, products, meta)
}

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// GetCategory returns one active category by its URL slug.
func (h *PublicCatalogHandler) GetCategory(c *gin.Context) {
	category, err := h.categoryService.GetPublicBySlug(c.Request.Context(), c.Param("slug"))
	if err != nil {
		response.NotFound(c, "Category not found")
		return
	}
	response.Success(c, http.StatusOK, category)
}

// GetProduct returns one active product. The path segment may be the product UUID or its URL slug.
func (h *PublicCatalogHandler) GetProduct(c *gin.Context) {
	idOrSlug := c.Param("id")
	var (
		p   *dto.ProductPublicResponse
		err error
	)
	if uuidPattern.MatchString(idOrSlug) {
		p, err = h.productService.GetPublicByID(c.Request.Context(), idOrSlug)
	} else {
		p, err = h.productService.GetPublicBySlug(c.Request.Context(), idOrSlug)
	}
	if err != nil {
		response.NotFound(c, "Product not found or currently unavailable")
		return
	}

	c.Header("Cache-Control", "no-store, no-cache, must-revalidate")
	c.Header("Pragma", "no-cache")
	response.Success(c, http.StatusOK, p)
}
