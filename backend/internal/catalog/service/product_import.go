package service

import (
	"bytes"
	"context"
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"math"
	"net/url"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode/utf8"

	"distribution-management/internal/catalog/dto"
	"distribution-management/internal/catalog/model"

	"github.com/xuri/excelize/v2"
	"gorm.io/gorm"
)

// Spreadsheet import limits.
const (
	MaxImportFileBytes = 5 << 20
	MaxImportRows      = 2000
	maxImagesPerRow    = 5
)

// importColumn is one column of the import spreadsheet. Headers are matched loosely
// (case, spaces and punctuation are ignored), and a few common alternative names are accepted.
type importColumn struct {
	Key      string
	Header   string
	Required bool
	Aliases  []string
	Example  string
	Help     string
}

var importColumns = []importColumn{
	{Key: "sku", Header: "SKU", Required: true, Aliases: []string{"code", "item code", "product code"}, Example: "GIFT-001",
		Help: "Unique product code. If the code already exists in the shop, that product is updated instead of added."},
	{Key: "name", Header: "Name", Required: true, Aliases: []string{"product name", "item name", "product"}, Example: "Rose Gold Photo Frame",
		Help: "Product name shown to customers (2–255 characters)."},
	{Key: "category", Header: "Category", Required: true, Aliases: []string{"category name"}, Example: "Photo Frames",
		Help: "Category name. A category that does not exist yet is created."},
	{Key: "price", Header: "Selling Price", Required: true, Aliases: []string{"price", "selling price (lkr)", "unit price"}, Example: "1850",
		Help: "Price in rupees, numbers only (for example 1850 or 1850.50)."},
	{Key: "cost", Header: "Cost Price", Aliases: []string{"cost"}, Example: "1200",
		Help: "Optional. What the shop pays for it. Only staff see this."},
	{Key: "stock", Header: "Stock", Aliases: []string{"quantity", "qty", "initial stock", "stock qty"}, Example: "25",
		Help: "Optional. Items on hand, for new products only. Change stock of existing products in Inventory."},
	{Key: "low_stock", Header: "Low Stock Alert", Aliases: []string{"low stock", "low stock threshold", "reorder level"}, Example: "5",
		Help: "Optional. Warn when stock falls to this number (default 5)."},
	{Key: "unit", Header: "Unit", Aliases: []string{"unit of measure", "uom"}, Example: "UNIT",
		Help: "Optional. UNIT, PACK, BOX, SET… (default UNIT)."},
	{Key: "min_qty", Header: "Min Order Qty", Aliases: []string{"min order quantity", "minimum order", "moq"}, Example: "1",
		Help: "Optional. Smallest quantity a customer can order (default 1)."},
	{Key: "active", Header: "Active", Aliases: []string{"visible", "is active", "status"}, Example: "Yes",
		Help: "Optional. Yes to show in the shop, No to hide (default Yes)."},
	{Key: "description", Header: "Description", Aliases: []string{"details"}, Example: "8x10 inch frame with a rose gold finish.",
		Help: "Optional. Product description."},
	{Key: "image_files", Header: "Image Files", Aliases: []string{"image file", "photo file", "photo files", "file name", "photo name", "photos"}, Example: "IMG_4521.jpg, IMG_4522.jpg",
		Help: "Optional. File names of this product's photos on your computer, separated by commas (for example IMG_4521.jpg, IMG_4522.jpg). The first one is the main photo. When you upload the sheet you also select these photos, and they are uploaded for you. Do not paste pictures into Excel."},
	{Key: "images", Header: "Image URLs", Aliases: []string{"image url", "image", "images", "image link"}, Example: "",
		Help: "Optional. Public https:// links to photos that are already online, separated by commas. Each photo is copied to the shop's image storage after the import."},
}

type importRow struct {
	Row          int
	SKU          string
	Name         string
	CategoryName string
	CategorySlug string
	Price        float64
	Cost         float64
	Stock        int
	LowStock     *int
	Unit         string
	MinQty       int
	Active       bool
	Description  string
	Images       []string
	Files        []string
	Existing     *model.Product
	ProductID    string // set once saved
}

type importPlan struct {
	Rows   []importRow
	Result dto.ProductImportResult
	// NewCategories maps slug -> display name for categories that must be created.
	NewCategories map[string]string
}

// ImportProducts validates a spreadsheet and, unless dryRun is set or a row has errors,
// creates and updates all its products in one transaction (all or nothing).
func (s *productService) ImportProducts(ctx context.Context, actorID, filename string, data []byte, dryRun bool, ip, ua string) (*dto.ProductImportResult, error) {
	rows, err := readSpreadsheet(filename, data)
	if err != nil {
		return nil, err
	}

	var categories []model.Category
	if err := s.db.WithContext(ctx).Find(&categories).Error; err != nil {
		return nil, err
	}
	skus := collectSKUs(rows)
	existing := map[string]*model.Product{}
	if len(skus) > 0 {
		var products []model.Product
		if err := s.db.WithContext(ctx).Where("LOWER(sku) IN ?", skus).Find(&products).Error; err != nil {
			return nil, err
		}
		for i := range products {
			existing[strings.ToLower(products[i].SKU)] = &products[i]
		}
	}

	plan, err := buildImportPlan(rows, categories, existing)
	if err != nil {
		return nil, err
	}
	if dryRun || len(plan.Result.Errors) > 0 {
		return &plan.Result, nil
	}

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		catIDs := map[string]int{}
		for _, c := range categories {
			catIDs[c.Slug] = c.ID
		}
		for slug, name := range plan.NewCategories {
			cat := &model.Category{Name: name, Slug: slug, IsActive: true}
			if err := tx.Create(cat).Error; err != nil {
				return fmt.Errorf("could not create category %q: %w", name, err)
			}
			catIDs[slug] = cat.ID
		}

		for i := range plan.Rows {
			r := &plan.Rows[i]
			if err := s.saveImportRow(ctx, tx, r, catIDs[r.CategorySlug]); err != nil {
				return fmt.Errorf("row %d (%s): %w", r.Row, r.SKU, err)
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	plan.Result.Imported = true
	plan.Result.PendingImages = []dto.ProductImportImages{}
	for _, r := range plan.Rows {
		if len(r.Images) > 0 || len(r.Files) > 0 {
			plan.Result.PendingImages = append(plan.Result.PendingImages, dto.ProductImportImages{
				Row: r.Row, SKU: r.SKU, ProductID: r.ProductID, URLs: r.Images, Files: r.Files, ExistingPhotos: []string{},
			})
		}
	}
	s.attachExistingPhotoNames(ctx, plan.Result.PendingImages)
	s.auditService.LogAction(ctx, &actorID, "IMPORT_PRODUCTS", "products", "", nil, map[string]any{
		"file":           filepath.Base(filename),
		"created":        plan.Result.ToCreate,
		"updated":        plan.Result.ToUpdate,
		"new_categories": plan.Result.NewCategories,
	}, ip, ua)
	return &plan.Result, nil
}

// attachExistingPhotoNames lists the photo names products already have, so importing the same
// sheet twice does not upload the same photo files again.
func (s *productService) attachExistingPhotoNames(ctx context.Context, pending []dto.ProductImportImages) {
	ids := make([]string, 0, len(pending))
	for _, p := range pending {
		if len(p.Files) > 0 {
			ids = append(ids, p.ProductID)
		}
	}
	if len(ids) == 0 {
		return
	}
	var rows []struct {
		ProductID string
		AltText   string
	}
	if err := s.db.WithContext(ctx).Model(&model.ProductImage{}).Select("product_id, alt_text").
		Where("product_id IN ?", ids).Scan(&rows).Error; err != nil {
		return
	}
	names := map[string][]string{}
	for _, r := range rows {
		names[r.ProductID] = append(names[r.ProductID], r.AltText)
	}
	for i := range pending {
		if n := names[pending[i].ProductID]; n != nil {
			pending[i].ExistingPhotos = n
		}
	}
}

func (s *productService) saveImportRow(ctx context.Context, tx *gorm.DB, r *importRow, categoryID int) error {
	lowStock := 5
	if r.LowStock != nil {
		lowStock = *r.LowStock
	}

	if p := r.Existing; p != nil {
		r.ProductID = p.ID
		p.CategoryID = categoryID
		p.Name = r.Name
		p.Description = r.Description
		p.UnitOfMeasure = r.Unit
		p.SellingPrice = r.Price
		p.CostPrice = r.Cost
		p.MinOrderQuantity = r.MinQty
		p.IsActive = r.Active
		if err := tx.Model(p).Select("CategoryID", "Name", "Description", "UnitOfMeasure", "SellingPrice",
			"CostPrice", "MinOrderQuantity", "IsActive").Updates(p).Error; err != nil {
			return err
		}
		if r.LowStock != nil {
			if err := tx.Exec("UPDATE product_stock SET low_stock_threshold = ? WHERE product_id = ?", lowStock, p.ID).Error; err != nil {
				return err
			}
		}
		return nil
	}

	product := &model.Product{
		CategoryID:       categoryID,
		SKU:              r.SKU,
		Name:             r.Name,
		Slug:             generateSlug(fmt.Sprintf("%s-%s", r.Name, r.SKU)),
		Description:      r.Description,
		UnitOfMeasure:    r.Unit,
		SellingPrice:     r.Price,
		CostPrice:        r.Cost,
		MinOrderQuantity: r.MinQty,
		IsActive:         r.Active,
	}
	if err := s.repo.Create(ctx, tx, product); err != nil {
		return err
	}
	if r.Stock > 0 {
		if err := s.invService.ReceiveStockTx(ctx, tx, product.ID, r.Stock, "INITIAL_SETUP", "Initial stock from spreadsheet import"); err != nil {
			return err
		}
		if err := tx.Exec("UPDATE product_stock SET low_stock_threshold = ? WHERE product_id = ?", lowStock, product.ID).Error; err != nil {
			return err
		}
	} else if err := tx.Exec("INSERT INTO product_stock (product_id, current_stock, allocated_stock, low_stock_threshold) VALUES (?, 0, 0, ?)", product.ID, lowStock).Error; err != nil {
		return err
	}
	r.ProductID = product.ID
	return nil
}

// readSpreadsheet returns the cells of the first worksheet of an .xlsx file, or of a .csv file.
func readSpreadsheet(filename string, data []byte) ([][]string, error) {
	switch strings.ToLower(filepath.Ext(filename)) {
	case ".xlsx", ".xlsm":
		f, err := excelize.OpenReader(bytes.NewReader(data))
		if err != nil {
			return nil, errors.New("could not read the Excel file. Save it as .xlsx and try again")
		}
		defer f.Close()
		sheets := f.GetSheetList()
		if len(sheets) == 0 {
			return nil, errors.New("the Excel file has no sheets")
		}
		// Raw values keep numbers free of display formatting such as thousands separators.
		rows, err := f.GetRows(sheets[0], excelize.Options{RawCellValue: true})
		if err != nil {
			return nil, errors.New("could not read the first sheet of the Excel file")
		}
		return rows, nil
	case ".csv":
		data = bytes.TrimPrefix(data, []byte("\xef\xbb\xbf"))
		r := csv.NewReader(bytes.NewReader(data))
		r.FieldsPerRecord = -1
		r.LazyQuotes = true
		var rows [][]string
		for {
			rec, err := r.Read()
			if err == io.EOF {
				break
			}
			if err != nil {
				return nil, errors.New("could not read the CSV file")
			}
			rows = append(rows, rec)
		}
		return rows, nil
	case ".xls":
		return nil, errors.New("old .xls files are not supported. In Excel choose File → Save As → Excel Workbook (.xlsx)")
	default:
		return nil, errors.New("upload an Excel (.xlsx) or CSV file")
	}
}

var headerNoise = regexp.MustCompile(`[^a-z0-9]+`)

func normalizeHeader(h string) string {
	h = strings.TrimSuffix(strings.TrimSpace(strings.ToLower(h)), "*")
	return headerNoise.ReplaceAllString(h, "")
}

// headerRowIndex finds the header row (the first row with a SKU and a Name column) within the first 10 rows.
func headerRowIndex(rows [][]string) (int, map[string]int, error) {
	lookup := map[string]string{}
	for _, c := range importColumns {
		lookup[normalizeHeader(c.Header)] = c.Key
		for _, a := range c.Aliases {
			lookup[normalizeHeader(a)] = c.Key
		}
	}
	for i := 0; i < len(rows) && i < 10; i++ {
		cols := map[string]int{}
		for j, cell := range rows[i] {
			if key, ok := lookup[normalizeHeader(cell)]; ok {
				if _, dup := cols[key]; !dup {
					cols[key] = j
				}
			}
		}
		if _, ok := cols["sku"]; ok {
			if _, ok := cols["name"]; ok {
				var missing []string
				for _, c := range importColumns {
					if _, ok := cols[c.Key]; c.Required && !ok {
						missing = append(missing, c.Header)
					}
				}
				if len(missing) > 0 {
					return 0, nil, fmt.Errorf("the sheet is missing these columns: %s. Download the template to see the expected columns", strings.Join(missing, ", "))
				}
				return i, cols, nil
			}
		}
	}
	return 0, nil, errors.New("could not find the header row. The first row should contain column names such as SKU, Name, Category and Selling Price. Download the template to start from")
}

func collectSKUs(rows [][]string) []string {
	hdr, cols, err := headerRowIndex(rows)
	if err != nil {
		return nil
	}
	var skus []string
	for _, row := range rows[hdr+1:] {
		if sku := strings.ToLower(cellAt(row, cols, "sku")); sku != "" {
			skus = append(skus, sku)
		}
	}
	return skus
}

func cellAt(row []string, cols map[string]int, key string) string {
	i, ok := cols[key]
	if !ok || i >= len(row) {
		return ""
	}
	return strings.TrimSpace(row[i])
}

func isBlankRow(row []string) bool {
	for _, c := range row {
		if strings.TrimSpace(c) != "" {
			return false
		}
	}
	return true
}

var moneyNoise = regexp.MustCompile(`(?i)^(rs\.?|lkr)\s*|[,\s]`)

func parseNumber(s string) (float64, bool) {
	s = moneyNoise.ReplaceAllString(strings.TrimSpace(s), "")
	v, err := strconv.ParseFloat(s, 64)
	if err != nil || math.IsNaN(v) || math.IsInf(v, 0) {
		return 0, false
	}
	return v, true
}

func parseWhole(s string) (int, bool) {
	v, ok := parseNumber(s)
	if !ok || v != math.Trunc(v) || v < 0 || v > 1_000_000_000 {
		return 0, false
	}
	return int(v), true
}

func parseYesNo(s string) (bool, bool) {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "", "yes", "y", "true", "1", "active", "show", "visible":
		return true, true
	case "no", "n", "false", "0", "inactive", "hide", "hidden":
		return false, true
	}
	return false, false
}

var imageSplit = regexp.MustCompile(`[\s,;]+`)

func parseImageURLs(s string) ([]string, error) {
	var out []string
	seen := map[string]bool{}
	for _, part := range imageSplit.Split(strings.TrimSpace(s), -1) {
		if part == "" || seen[part] {
			continue
		}
		u, err := url.Parse(part)
		if err != nil || u.Scheme != "https" || u.Host == "" || len(part) > 1000 {
			return nil, fmt.Errorf("%q is not a valid https:// image link", truncateRunes(part, 60))
		}
		seen[part] = true
		out = append(out, part)
	}
	if len(out) > maxImagesPerRow {
		return nil, fmt.Errorf("at most %d image links per product", maxImagesPerRow)
	}
	return out, nil
}

var fileSplit = regexp.MustCompile(`[,;\r\n]+`)

// parseImageFiles reads photo file names. Full paths (C:\Photos\a.jpg) are reduced to the name.
func parseImageFiles(s string) ([]string, error) {
	var out []string
	seen := map[string]bool{}
	for _, part := range fileSplit.Split(s, -1) {
		part = strings.TrimSpace(strings.Trim(strings.TrimSpace(part), `"'`))
		if part == "" {
			continue
		}
		name := strings.TrimSpace(part[strings.LastIndexAny(part, `/\`)+1:])
		switch strings.ToLower(filepath.Ext(name)) {
		case ".jpg", ".jpeg", ".png", ".webp":
		default:
			return nil, fmt.Errorf("%q is not a photo file name (use .jpg, .jpeg, .png or .webp)", truncateRunes(name, 60))
		}
		if utf8.RuneCountInString(name) > 200 {
			return nil, errors.New("photo file names must be at most 200 characters")
		}
		if key := strings.ToLower(name); !seen[key] {
			seen[key] = true
			out = append(out, name)
		}
	}
	return out, nil
}

func truncateRunes(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n])
}

// isTemplateExample reports whether a row is the untouched example row of the downloaded template.
func isTemplateExample(row []string, cols map[string]int) bool {
	return cellAt(row, cols, "sku") == importColumns[0].Example && cellAt(row, cols, "name") == importColumns[1].Example
}

// buildImportPlan validates every row without touching the database.
func buildImportPlan(rows [][]string, categories []model.Category, existing map[string]*model.Product) (*importPlan, error) {
	hdr, cols, err := headerRowIndex(rows)
	if err != nil {
		return nil, err
	}

	plan := &importPlan{NewCategories: map[string]string{}}
	res := &plan.Result
	res.Errors = []dto.ProductImportIssue{}
	res.Warnings = []dto.ProductImportIssue{}
	res.NewCategories = []string{}
	res.ImageFiles = []string{}

	knownCats := map[string]bool{}
	for _, c := range categories {
		knownCats[c.Slug] = true
	}
	seenSKU := map[string]int{}
	seenSlug := map[string]int{}

	dataRows := 0
	for i := hdr + 1; i < len(rows); i++ {
		row := rows[i]
		if isBlankRow(row) {
			continue
		}
		if isTemplateExample(row, cols) {
			res.Warnings = append(res.Warnings, dto.ProductImportIssue{Row: i + 1, SKU: importColumns[0].Example,
				Message: "the example row from the template was skipped"})
			continue
		}
		dataRows++
		if dataRows > MaxImportRows {
			return nil, fmt.Errorf("the file has more than %d products. Split it into smaller files", MaxImportRows)
		}

		excelRow := i + 1
		r := importRow{Row: excelRow, Active: true, MinQty: 1, Unit: "UNIT"}
		fail := func(column, msg string) {
			res.Errors = append(res.Errors, dto.ProductImportIssue{Row: excelRow, SKU: r.SKU, Column: column, Message: msg})
		}
		before := len(res.Errors)

		r.SKU = cellAt(row, cols, "sku")
		switch n := utf8.RuneCountInString(r.SKU); {
		case n == 0:
			fail("SKU", "SKU is required")
		case n < 2 || n > 64:
			fail("SKU", "SKU must be 2–64 characters")
		default:
			key := strings.ToLower(r.SKU)
			if first, dup := seenSKU[key]; dup {
				fail("SKU", fmt.Sprintf("the same SKU is also on row %d", first))
			} else {
				seenSKU[key] = excelRow
			}
			r.Existing = existing[key]
		}

		r.Name = cellAt(row, cols, "name")
		if n := utf8.RuneCountInString(r.Name); n < 2 || n > 255 {
			fail("Name", "Name is required (2–255 characters)")
		}

		r.CategoryName = strings.Join(strings.Fields(cellAt(row, cols, "category")), " ")
		r.CategorySlug = generateSlug(r.CategoryName)
		switch {
		case r.CategorySlug == "":
			fail("Category", "Category is required")
		case utf8.RuneCountInString(r.CategoryName) > 100:
			fail("Category", "Category name must be at most 100 characters")
		case !knownCats[r.CategorySlug]:
			if _, ok := plan.NewCategories[r.CategorySlug]; !ok {
				plan.NewCategories[r.CategorySlug] = r.CategoryName
			}
		}

		if v, ok := parseNumber(cellAt(row, cols, "price")); !ok || v <= 0 || v >= 1e10 {
			fail("Selling Price", "Selling Price must be a number above 0")
		} else {
			r.Price = math.Round(v*100) / 100
		}

		if raw := cellAt(row, cols, "cost"); raw != "" {
			if v, ok := parseNumber(raw); !ok || v < 0 || v >= 1e10 {
				fail("Cost Price", "Cost Price must be a number (0 or more)")
			} else {
				r.Cost = math.Round(v*100) / 100
			}
		}

		if raw := cellAt(row, cols, "stock"); raw != "" {
			if v, ok := parseWhole(raw); !ok {
				fail("Stock", "Stock must be a whole number (0 or more)")
			} else if r.Existing != nil && v > 0 {
				res.Warnings = append(res.Warnings, dto.ProductImportIssue{Row: excelRow, SKU: r.SKU, Column: "Stock",
					Message: "this product already exists, so its stock was not changed. Use Inventory → Adjust Stock"})
			} else {
				r.Stock = v
			}
		}

		if raw := cellAt(row, cols, "low_stock"); raw != "" {
			if v, ok := parseWhole(raw); !ok {
				fail("Low Stock Alert", "Low Stock Alert must be a whole number (0 or more)")
			} else {
				r.LowStock = &v
			}
		}

		if raw := cellAt(row, cols, "unit"); raw != "" {
			if utf8.RuneCountInString(raw) > 32 {
				fail("Unit", "Unit must be at most 32 characters")
			} else {
				r.Unit = strings.ToUpper(raw)
			}
		}

		if raw := cellAt(row, cols, "min_qty"); raw != "" {
			if v, ok := parseWhole(raw); !ok || v < 1 {
				fail("Min Order Qty", "Min Order Qty must be a whole number, 1 or more")
			} else {
				r.MinQty = v
			}
		}

		if v, ok := parseYesNo(cellAt(row, cols, "active")); !ok {
			fail("Active", "Active must be Yes or No")
		} else {
			r.Active = v
		}

		r.Description = cellAt(row, cols, "description")
		if utf8.RuneCountInString(r.Description) > 10000 {
			fail("Description", "Description must be at most 10,000 characters")
		}

		if imgs, err := parseImageURLs(cellAt(row, cols, "images")); err != nil {
			fail("Image URLs", err.Error())
		} else {
			r.Images = imgs
		}
		if files, err := parseImageFiles(cellAt(row, cols, "image_files")); err != nil {
			fail("Image Files", err.Error())
		} else {
			r.Files = files
		}
		if len(r.Images)+len(r.Files) > maxImagesPerRow {
			fail("Image Files", fmt.Sprintf("at most %d photos per product (files and links together)", maxImagesPerRow))
		}

		if r.Existing == nil && len(res.Errors) == before {
			slug := generateSlug(fmt.Sprintf("%s-%s", r.Name, r.SKU))
			if first, dup := seenSlug[slug]; dup {
				fail("SKU", fmt.Sprintf("this name and SKU make the same web address as row %d. Change the SKU slightly", first))
			} else {
				seenSlug[slug] = excelRow
			}
		}

		if len(res.Errors) == before {
			res.ImageLinks += len(r.Images)
			res.ImageFiles = append(res.ImageFiles, r.Files...)
			if r.Existing != nil {
				res.ToUpdate++
			} else {
				res.ToCreate++
			}
			plan.Rows = append(plan.Rows, r)
		}
	}

	if dataRows == 0 {
		return nil, errors.New("the sheet has no products under the header row")
	}
	res.TotalRows = dataRows
	for _, name := range plan.NewCategories {
		res.NewCategories = append(res.NewCategories, name)
	}
	sort.Strings(res.NewCategories)
	if len(res.Errors) > 0 {
		res.ToCreate, res.ToUpdate, res.ImageLinks = 0, 0, 0
		res.ImageFiles = []string{}
		res.NewCategories = []string{}
		plan.Rows = nil
	}
	return plan, nil
}

// ImportTemplate builds an .xlsx file with the import columns, an example row and instructions.
func (s *productService) ImportTemplate(ctx context.Context) ([]byte, error) {
	var categories []model.Category
	if err := s.db.WithContext(ctx).Order("name ASC").Find(&categories).Error; err != nil {
		return nil, err
	}
	return buildImportTemplate(categories)
}

func buildImportTemplate(categories []model.Category) ([]byte, error) {
	f := excelize.NewFile()
	defer f.Close()

	const sheet = "Products"
	if err := f.SetSheetName("Sheet1", sheet); err != nil {
		return nil, err
	}
	required, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Color: "FFFFFF"},
		Fill: excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{"9D174D"}},
	})
	optional, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true},
		Fill: excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{"FCE7F3"}},
	})
	example, _ := f.NewStyle(&excelize.Style{Font: &excelize.Font{Italic: true, Color: "6B7280"}})
	textFmt, _ := f.NewStyle(&excelize.Style{NumFmt: 49}) // "@" keeps codes like 00123 as typed

	for i, c := range importColumns {
		col, _ := excelize.ColumnNumberToName(i + 1)
		header := c.Header
		style := optional
		if c.Required {
			header += " *"
			style = required
		}
		_ = f.SetCellStr(sheet, col+"1", header)
		_ = f.SetCellStyle(sheet, col+"1", col+"1", style)
		_ = f.SetCellStr(sheet, col+"2", c.Example)
		_ = f.SetColWidth(sheet, col, col, math.Max(14, float64(len(c.Header)+4)))
	}
	last, _ := excelize.ColumnNumberToName(len(importColumns))
	_ = f.SetCellStyle(sheet, "A2", last+"2", example)
	_ = f.SetColStyle(sheet, "A", textFmt)
	_ = f.SetColWidth(sheet, "B", "B", 32)
	_ = f.SetColWidth(sheet, "K", "M", 40)
	_ = f.SetPanes(sheet, &excelize.Panes{Freeze: true, YSplit: 1, TopLeftCell: "A2", ActivePane: "bottomLeft"})

	const help = "How to fill"
	if _, err := f.NewSheet(help); err != nil {
		return nil, err
	}
	bold, _ := f.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true}})
	wrap, _ := f.NewStyle(&excelize.Style{Alignment: &excelize.Alignment{WrapText: true, Vertical: "top"}})
	lines := [][2]string{
		{"Step 1", "Fill one product per row on the Products sheet, starting at row 2. Replace or delete the grey example row."},
		{"Step 2", "Columns marked * are required. Keep the header row (row 1) as it is."},
		{"Step 3", "Save the file as .xlsx, then upload it on Admin → Products → Import from Excel."},
		{"Step 4", "Check the preview. Nothing is saved until you press Import, and nothing is saved if any row has a problem."},
		{"", ""},
	}
	for _, c := range importColumns {
		name := c.Header
		if c.Required {
			name += " *"
		}
		lines = append(lines, [2]string{name, c.Help})
	}
	if len(categories) > 0 {
		lines = append(lines, [2]string{"", ""}, [2]string{"Existing categories", "Use these names to put products in a category that already exists:"})
		for _, c := range categories {
			lines = append(lines, [2]string{"", c.Name})
		}
	}
	for i, l := range lines {
		row := strconv.Itoa(i + 1)
		_ = f.SetCellStr(help, "A"+row, l[0])
		_ = f.SetCellStr(help, "B"+row, l[1])
	}
	_ = f.SetColWidth(help, "A", "A", 22)
	_ = f.SetColWidth(help, "B", "B", 100)
	_ = f.SetColStyle(help, "A", bold)
	_ = f.SetColStyle(help, "B", wrap)
	f.SetActiveSheet(0)

	buf, err := f.WriteToBuffer()
	if err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}
