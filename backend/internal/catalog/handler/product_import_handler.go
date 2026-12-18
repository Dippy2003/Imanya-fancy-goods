package handler

import (
	"io"
	"net/http"
	"strconv"
	"time"

	"distribution-management/internal/catalog/dto"
	"distribution-management/internal/catalog/service"
	"distribution-management/internal/platform/middleware"
	"distribution-management/internal/platform/response"

	"github.com/gin-gonic/gin"
)

// Import reads an uploaded .xlsx/.csv product sheet (form field "file"). With ?dry_run=true it
// only reports what would happen; otherwise it saves everything, or nothing if a row has errors.
func (h *ProductHandler) Import(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, service.MaxImportFileBytes+1<<20)
	fh, err := c.FormFile("file")
	if err != nil {
		response.BadRequest(c, "Choose an Excel (.xlsx) or CSV file to upload (max 5 MB)")
		return
	}
	if fh.Size > service.MaxImportFileBytes {
		response.BadRequest(c, "The file is larger than 5 MB. Split it into smaller files")
		return
	}
	f, err := fh.Open()
	if err != nil {
		response.BadRequest(c, "Could not read the uploaded file")
		return
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, service.MaxImportFileBytes+1))
	if err != nil {
		response.BadRequest(c, "Could not read the uploaded file")
		return
	}

	dryRun := c.Query("dry_run") == "true"
	actorID := middleware.GetCurrentUserID(c)
	res, err := h.productService.ImportProducts(c.Request.Context(), actorID, fh.Filename, data, dryRun, c.ClientIP(), c.Request.UserAgent())
	if err != nil {
		response.BadRequest(c, err.Error())
		return
	}
	response.Success(c, http.StatusOK, res)
}

// ImportTemplate downloads an .xlsx template with the expected columns.
func (h *ProductHandler) ImportTemplate(c *gin.Context) {
	data, err := h.productService.ImportTemplate(c.Request.Context())
	if err != nil {
		response.InternalServerError(c, "Could not create the template")
		return
	}
	c.Header("Content-Disposition", `attachment; filename="product-import-template.xlsx"`)
	c.Data(http.StatusOK, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", data)
}

// AddImageFromURL copies a public https image (from an imported sheet) to image storage.
func (h *ProductHandler) AddImageFromURL(c *gin.Context) {
	var req dto.ImageFromURLRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "Send the image link as {\"url\": \"https://...\"}")
		return
	}
	actorID := middleware.GetCurrentUserID(c)
	img, err := h.productService.AddImageFromURL(c.Request.Context(), actorID, c.Param("id"), req.URL, c.ClientIP(), c.Request.UserAgent())
	if err != nil {
		response.BadRequest(c, err.Error())
		return
	}
	response.Success(c, http.StatusCreated, img)
}

// LookupSKUs returns the products whose SKUs match, for matching photo file names to products.
func (h *ProductHandler) LookupSKUs(c *gin.Context) {
	var req dto.SKULookupRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.BadRequest(c, "Send up to 5000 SKUs as {\"skus\": [...]}")
		return
	}
	items, err := h.productService.LookupSKUs(c.Request.Context(), req.SKUs)
	if err != nil {
		response.InternalServerError(c, "Could not look up products")
		return
	}
	response.Success(c, http.StatusOK, items)
}

// exportWriteTimeout is how long one export download may take to send.
const exportWriteTimeout = 10 * time.Minute

// Export downloads every product as a zip: products.xlsx in the import format plus a photos/
// folder, so the same files can be uploaded again on Import from Excel.
func (h *ProductHandler) Export(c *gin.Context) {
	exp, err := h.productService.PrepareExport(c.Request.Context())
	if err != nil {
		response.InternalServerError(c, "Could not prepare the product export")
		return
	}
	// The server's normal 15-second write limit is too short for a zip with hundreds of photos.
	if err := http.NewResponseController(c.Writer).SetWriteDeadline(time.Now().Add(exportWriteTimeout)); err != nil {
		response.InternalServerError(c, "Could not prepare the product export")
		return
	}
	name := "imanya-products-" + time.Now().Format("2006-01-02") + ".zip"
	c.Header("Content-Disposition", `attachment; filename="`+name+`"`)
	c.Header("Content-Type", "application/zip")
	c.Header("X-Export-Products", strconv.Itoa(exp.Products))
	c.Header("X-Export-Photos", strconv.Itoa(len(exp.Photos)))
	c.Status(http.StatusOK)
	if err := exp.WriteZip(c.Request.Context(), c.Writer); err != nil {
		// Headers are already sent; the browser sees a broken download.
		_ = c.Error(err)
	}
}
