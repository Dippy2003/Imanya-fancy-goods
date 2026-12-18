package service

import (
	"archive/zip"
	"bytes"
	"context"
	"errors"
	"io"
	"strings"
	"testing"

	"distribution-management/internal/catalog/model"
	invModel "distribution-management/internal/inventory/model"
)

func TestExportFileName(t *testing.T) {
	used := map[string]bool{}
	img := func(url, alt string) model.ProductImage { return model.ProductImage{ImageURL: url, AltText: alt} }

	cases := []struct {
		sku   string
		index int
		img   model.ProductImage
		want  string
	}{
		{"Y025", 0, img("https://x/imanya/a.jpg", "Y025.jpg"), "Y025.jpg"},                // keeps the original name
		{"Q-95", 0, img("https://x/imanya/b.png", ""), "Q-95.png"},                        // no name: SKU + URL extension
		{"Q-95", 1, img("https://x/imanya/c.jpg?v=1", ""), "Q-95-2.jpg"},                  // second photo
		{"W/1", 0, img("https://x/imanya/d", "../evil.jpg"), "W_1.jpg"},                   // unsafe name and SKU are cleaned
		{"Y025", 0, img("https://x/imanya/e.jpg", "y025.JPG"), "Y025-2.jpg"},              // name already used (any case)
		{"T372", 0, img("https://x/imanya/f.webp", "photo of bracelet.txt"), "T372.webp"}, // not an image name
	}
	for _, c := range cases {
		if got := exportFileName(c.sku, c.index, c.img, used); got != c.want {
			t.Errorf("exportFileName(%q, %d, %q) = %q, want %q", c.sku, c.index, c.img.AltText, got, c.want)
		}
	}
}

func TestExportSheetImportsBack(t *testing.T) {
	cat := model.Category{ID: 1, Name: "Hair Accessories", Slug: "hair-accessories", IsActive: true}
	products := []model.Product{
		{SKU: "011", Name: "FEATHER COMB 8\" LADIES", Category: cat, SellingPrice: 33, UnitOfMeasure: "UNIT",
			MinOrderQuantity: 1, IsActive: true, Stock: &invModel.ProductStock{CurrentStock: 40, LowStockThreshold: 5}},
		{SKU: "W-402", Name: "HAIR ORNAMENT", Category: cat, SellingPrice: 505, CostPrice: 300, UnitOfMeasure: "UNIT",
			MinOrderQuantity: 2, IsActive: false, Description: "Bridal hair vine"},
	}
	files := [][]string{{"011.jpg"}, {"W-402.jpg", "W-402-2.jpg"}}

	data, err := buildExportSheet(products, files)
	if err != nil {
		t.Fatal(err)
	}
	rows, err := readSpreadsheet("products.xlsx", data)
	if err != nil {
		t.Fatal(err)
	}
	existing := map[string]*model.Product{"011": &products[0], "w-402": &products[1]}
	plan, err := buildImportPlan(rows, []model.Category{cat}, existing)
	if err != nil {
		t.Fatal(err)
	}
	if len(plan.Result.Errors) > 0 {
		t.Fatalf("exported sheet does not import cleanly: %+v", plan.Result.Errors)
	}
	if plan.Result.ToUpdate != 2 || plan.Result.ToCreate != 0 {
		t.Fatalf("want 2 updates, got create=%d update=%d", plan.Result.ToCreate, plan.Result.ToUpdate)
	}
	// Stock is written so the sheet shows it; Import only uses it for new products.
	if !strings.Contains(strings.Join(rows[1], "|"), "|40|") {
		t.Errorf("stock 40 missing from exported row: %v", rows[1])
	}
	byKey := map[string]importRow{}
	for _, r := range plan.Rows {
		byKey[r.SKU] = r
	}
	if r := byKey["011"]; r.Price != 33 || !r.Active {
		t.Errorf("row 011 = %+v", r)
	}
	if r := byKey["W-402"]; r.Active || r.MinQty != 2 || r.Cost != 300 || strings.Join(r.Files, ",") != "W-402.jpg,W-402-2.jpg" {
		t.Errorf("row W-402 = %+v", r)
	}
}

type fakeOpener map[string]string

func (f fakeOpener) OpenImage(url string) (io.ReadCloser, error) {
	data, ok := f[url]
	if !ok {
		return nil, errors.New("not found")
	}
	return io.NopCloser(strings.NewReader(data)), nil
}

func TestWriteZip(t *testing.T) {
	exp := &ProductExport{
		Sheet: []byte("sheet"),
		Photos: []ExportPhoto{
			{SKU: "A1", FileName: "A1.jpg", URL: "u1"},
			{SKU: "B2", FileName: "B2.jpg", URL: "missing"},
			{SKU: "C3", FileName: "C3.png", URL: "u3"},
		},
		opener: fakeOpener{"u1": "one", "u3": "three"},
	}
	var buf bytes.Buffer
	if err := exp.WriteZip(context.Background(), &buf); err != nil {
		t.Fatal(err)
	}
	zr, err := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]string{}
	for _, f := range zr.File {
		rc, _ := f.Open()
		b, _ := io.ReadAll(rc)
		rc.Close()
		got[f.Name] = string(b)
	}
	if got["products.xlsx"] != "sheet" || got["photos/A1.jpg"] != "one" || got["photos/C3.png"] != "three" {
		t.Fatalf("zip contents = %v", got)
	}
	if _, ok := got["photos/B2.jpg"]; ok {
		t.Fatal("a photo that could not be read should not be in the zip")
	}
	if !strings.Contains(got["missing-photos.txt"], "B2\tB2.jpg") {
		t.Fatalf("missing-photos.txt = %q", got["missing-photos.txt"])
	}
}
