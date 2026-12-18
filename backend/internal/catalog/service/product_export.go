package service

import (
	"archive/zip"
	"context"
	"fmt"
	"io"
	"math"
	"path"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/xuri/excelize/v2"
	"gorm.io/gorm"

	"distribution-management/internal/catalog/model"
	"distribution-management/internal/platform/storage"
)

// exportPhotoWorkers is how many photos are downloaded at the same time while a zip is written.
const exportPhotoWorkers = 6

// ProductExport is a prepared "all products" download: the sheet is already built, and the
// photos are read from image storage while the zip is written.
type ProductExport struct {
	Sheet    []byte
	Photos   []ExportPhoto
	Products int
	opener   storage.ImageOpener
}

// ExportPhoto is one product photo and the file name it gets inside the zip's photos/ folder.
type ExportPhoto struct {
	SKU      string
	FileName string
	URL      string
}

// PrepareExport loads every product (hidden ones too) and builds products.xlsx in the import
// format, so the sheet and the photos folder can be uploaded again on Import from Excel.
func (s *productService) PrepareExport(ctx context.Context) (*ProductExport, error) {
	var products []model.Product
	err := s.db.WithContext(ctx).
		Preload("Category").
		Preload("Stock").
		Preload("Images", func(db *gorm.DB) *gorm.DB {
			return db.Order("is_primary DESC, sort_order ASC, created_at ASC")
		}).
		Order("sku ASC").
		Find(&products).Error
	if err != nil {
		return nil, err
	}

	exp := &ProductExport{Products: len(products)}
	if opener, ok := s.storage.(storage.ImageOpener); ok {
		exp.opener = opener
	}
	files := make([][]string, len(products))
	used := map[string]bool{}
	for i, p := range products {
		for n, img := range p.Images {
			name := exportFileName(p.SKU, n, img, used)
			files[i] = append(files[i], name)
			exp.Photos = append(exp.Photos, ExportPhoto{SKU: p.SKU, FileName: name, URL: img.ImageURL})
		}
	}

	exp.Sheet, err = buildExportSheet(products, files)
	if err != nil {
		return nil, err
	}
	return exp, nil
}

var unsafeFileChars = regexp.MustCompile(`[^A-Za-z0-9._ -]+`)

// exportFileName names a photo in the zip. It keeps the photo's original file name (stored as
// its alt text) when that is safe and unique, because Import skips photos a product already has
// under the same name; otherwise it uses the SKU, as in SKU.jpg, SKU-2.jpg.
func exportFileName(sku string, index int, img model.ProductImage, used map[string]bool) string {
	take := func(name string) bool {
		key := strings.ToLower(name)
		if used[key] {
			return false
		}
		used[key] = true
		return true
	}

	alt := strings.TrimSpace(img.AltText)
	if allowedImageExt(strings.ToLower(path.Ext(alt))) && unsafeFileChars.ReplaceAllString(alt, "") == alt &&
		strings.Trim(alt, " .") == alt && take(alt) {
		return alt
	}

	ext := strings.ToLower(path.Ext(strings.SplitN(img.ImageURL, "?", 2)[0]))
	if !allowedImageExt(ext) {
		ext = ".jpg"
	}
	base := strings.Trim(unsafeFileChars.ReplaceAllString(sku, "_"), " .")
	if base == "" {
		base = "product"
	}
	if index == 0 && take(base+ext) {
		return base + ext
	}
	for n := index + 1; ; n++ {
		if name := fmt.Sprintf("%s-%d%s", base, n, ext); n > 1 && take(name) {
			return name
		}
	}
}

func allowedImageExt(ext string) bool {
	switch ext {
	case ".jpg", ".jpeg", ".png", ".webp":
		return true
	}
	return false
}

func buildExportSheet(products []model.Product, files [][]string) ([]byte, error) {
	f := excelize.NewFile()
	defer f.Close()

	const sheet = "Products"
	if err := f.SetSheetName("Sheet1", sheet); err != nil {
		return nil, err
	}
	header, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Color: "FFFFFF"},
		Fill: excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{"9D174D"}},
	})
	textFmt, _ := f.NewStyle(&excelize.Style{NumFmt: 49})
	for i, c := range importColumns {
		col, _ := excelize.ColumnNumberToName(i + 1)
		h := c.Header
		if c.Required {
			h += " *"
		}
		_ = f.SetCellStr(sheet, col+"1", h)
		_ = f.SetColWidth(sheet, col, col, math.Max(14, float64(len(c.Header)+4)))
	}
	last, _ := excelize.ColumnNumberToName(len(importColumns))
	_ = f.SetCellStyle(sheet, "A1", last+"1", header)
	_ = f.SetColStyle(sheet, "A", textFmt)
	_ = f.SetColWidth(sheet, "B", "B", 32)
	_ = f.SetColWidth(sheet, "K", "M", 40)
	_ = f.SetPanes(sheet, &excelize.Panes{Freeze: true, YSplit: 1, TopLeftCell: "A2", ActivePane: "bottomLeft"})

	for r, p := range products {
		stock, lowStock := 0, 5
		if p.Stock != nil {
			stock, lowStock = p.Stock.CurrentStock, p.Stock.LowStockThreshold
		}
		active := "No"
		if p.IsActive {
			active = "Yes"
		}
		values := map[string]any{
			"sku":         p.SKU,
			"name":        p.Name,
			"category":    p.Category.Name,
			"price":       p.SellingPrice,
			"cost":        p.CostPrice,
			"stock":       stock,
			"low_stock":   lowStock,
			"unit":        p.UnitOfMeasure,
			"min_qty":     p.MinOrderQuantity,
			"active":      active,
			"description": p.Description,
			"image_files": strings.Join(files[r], ", "),
			"images":      "",
		}
		row := strconv.Itoa(r + 2)
		for i, c := range importColumns {
			col, _ := excelize.ColumnNumberToName(i + 1)
			switch v := values[c.Key].(type) {
			case string:
				_ = f.SetCellStr(sheet, col+row, v)
			default:
				_ = f.SetCellValue(sheet, col+row, v)
			}
		}
	}

	buf, err := f.WriteToBuffer()
	if err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// WriteZip streams the zip: products.xlsx first, then photos/<file name>. Photos that cannot be
// read are listed in missing-photos.txt instead of stopping the download.
func (e *ProductExport) WriteZip(ctx context.Context, w io.Writer) error {
	zw := zip.NewWriter(w)
	now := time.Now()

	if err := writeZipFile(zw, "products.xlsx", now, e.Sheet, zip.Deflate); err != nil {
		return err
	}

	type fetched struct {
		data []byte
		err  error
	}
	results := make([]chan fetched, len(e.Photos))
	for i := range results {
		results[i] = make(chan fetched, 1)
	}
	jobs := make(chan int)
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	for w := 0; w < exportPhotoWorkers; w++ {
		go func() {
			for i := range jobs {
				data, err := e.readPhoto(e.Photos[i].URL)
				results[i] <- fetched{data, err}
			}
		}()
	}
	go func() {
		defer close(jobs)
		for i := range e.Photos {
			select {
			case jobs <- i:
			case <-ctx.Done():
				return
			}
		}
	}()

	var missing []string
	for i, ph := range e.Photos {
		var res fetched
		select {
		case res = <-results[i]:
		case <-ctx.Done():
			return ctx.Err()
		}
		if res.err != nil {
			missing = append(missing, fmt.Sprintf("%s\t%s\t%s", ph.SKU, ph.FileName, res.err))
			continue
		}
		// Photos are already compressed, so store them as they are.
		if err := writeZipFile(zw, "photos/"+ph.FileName, now, res.data, zip.Store); err != nil {
			return err
		}
	}

	if len(missing) > 0 {
		text := "These photos could not be included. SKU, file name, reason:\n" + strings.Join(missing, "\n") + "\n"
		if err := writeZipFile(zw, "missing-photos.txt", now, []byte(text), zip.Deflate); err != nil {
			return err
		}
	}
	return zw.Close()
}

func (e *ProductExport) readPhoto(url string) ([]byte, error) {
	if e.opener == nil {
		return nil, storage.ErrNotOwnedImage
	}
	rc, err := e.opener.OpenImage(url)
	if err != nil {
		return nil, err
	}
	defer rc.Close()
	return io.ReadAll(rc)
}

func writeZipFile(zw *zip.Writer, name string, modified time.Time, data []byte, method uint16) error {
	fw, err := zw.CreateHeader(&zip.FileHeader{Name: name, Method: method, Modified: modified})
	if err != nil {
		return err
	}
	_, err = fw.Write(data)
	return err
}
