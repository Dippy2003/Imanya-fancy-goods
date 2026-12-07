package service

import (
	"strings"
	"testing"

	"distribution-management/internal/catalog/model"

	"github.com/xuri/excelize/v2"
)

var header = []string{"SKU *", "Name *", "Category *", "Selling Price *", "Cost Price", "Stock", "Low Stock Alert", "Unit", "Min Order Qty", "Active", "Description", "Image URLs"}

func TestBuildImportPlanValidRows(t *testing.T) {
	rows := [][]string{
		header,
		{"GIFT-001", "Rose Gold Photo Frame", "Photo Frames", "1850", "", "", "", "", "", "", "", ""}, // template example: skipped
		{"F-1", "Frame One", "photo  frames", "Rs 1,250.50", "900", "10", "3", "pack", "2", "No", "Nice", "https://a.test/1.jpg, https://a.test/2.jpg"},
		{},
		{"F-2", "Frame Two", "Mugs", "500", "", "", "", "", "", "", "", ""},
		{"OLD-1", "Existing Item", "Gifts", "300", "", "4", "", "", "", "yes", "", ""},
	}
	cats := []model.Category{{ID: 1, Name: "Photo Frames", Slug: "photo-frames"}, {ID: 2, Name: "Gifts", Slug: "gifts"}}
	existing := map[string]*model.Product{"old-1": {ID: "x", SKU: "OLD-1"}}

	plan, err := buildImportPlan(rows, cats, existing)
	if err != nil {
		t.Fatal(err)
	}
	res := plan.Result
	if len(res.Errors) != 0 {
		t.Fatalf("unexpected errors: %+v", res.Errors)
	}
	if res.TotalRows != 3 || res.ToCreate != 2 || res.ToUpdate != 1 {
		t.Fatalf("wrong counts: %+v", res)
	}
	if len(res.NewCategories) != 1 || res.NewCategories[0] != "Mugs" {
		t.Fatalf("expected only Mugs to be a new category, got %v", res.NewCategories)
	}
	if res.ImageLinks != 2 {
		t.Fatalf("expected 2 image links, got %d", res.ImageLinks)
	}
	if len(res.Warnings) != 2 { // example row skipped + stock ignored for existing product
		t.Fatalf("expected 2 warnings, got %+v", res.Warnings)
	}

	r := plan.Rows[0]
	if r.Row != 3 || r.Price != 1250.5 || r.Cost != 900 || r.Stock != 10 || *r.LowStock != 3 ||
		r.Unit != "PACK" || r.MinQty != 2 || r.Active || r.CategorySlug != "photo-frames" || len(r.Images) != 2 {
		t.Fatalf("row parsed wrongly: %+v", r)
	}
	if d := plan.Rows[1]; d.Unit != "UNIT" || d.MinQty != 1 || !d.Active || d.LowStock != nil {
		t.Fatalf("defaults not applied: %+v", d)
	}
	if plan.Rows[2].Existing == nil || plan.Rows[2].Stock != 0 {
		t.Fatalf("existing product should be updated without stock change: %+v", plan.Rows[2])
	}
}

func TestBuildImportPlanReportsEveryProblem(t *testing.T) {
	rows := [][]string{
		{"Product Code", "Product Name", "Category", "Price"}, // alternative header names
		{"A1", "Good", "Cat", "10"},
		{"A1", "Duplicate", "Cat", "10"},
		{"", "No sku", "Cat", "10"},
		{"B1", "x", "", "abc"},
	}
	plan, err := buildImportPlan(rows, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	res := plan.Result
	// row 3 duplicate SKU, row 4 missing SKU, row 5 short name + missing category + bad price
	if len(res.Errors) != 5 {
		t.Fatalf("expected 5 errors, got %d: %+v", len(res.Errors), res.Errors)
	}
	if res.Errors[0].Row != 3 || !strings.Contains(res.Errors[0].Message, "row 2") {
		t.Fatalf("duplicate SKU not reported: %+v", res.Errors[0])
	}
	if plan.Rows != nil || res.ToCreate != 0 || len(res.NewCategories) != 0 {
		t.Fatal("nothing may be imported when a row has errors")
	}
}

func TestBuildImportPlanRejectsBadValues(t *testing.T) {
	cases := map[string][]string{
		"Image URLs":    {"S1", "Name", "Cat", "10", "", "", "", "", "", "", "", "http://insecure.test/a.jpg"},
		"Stock":         {"S1", "Name", "Cat", "10", "", "2.5", "", "", "", "", "", ""},
		"Active":        {"S1", "Name", "Cat", "10", "", "", "", "", "", "maybe", "", ""},
		"Min Order Qty": {"S1", "Name", "Cat", "10", "", "", "", "", "0", "", "", ""},
		"Selling Price": {"S1", "Name", "Cat", "0", "", "", "", "", "", "", "", ""},
	}
	for column, row := range cases {
		plan, err := buildImportPlan([][]string{header, row}, nil, nil)
		if err != nil {
			t.Fatal(err)
		}
		if len(plan.Result.Errors) != 1 || plan.Result.Errors[0].Column != column {
			t.Errorf("%s: expected one error on that column, got %+v", column, plan.Result.Errors)
		}
	}
}

func TestBuildImportPlanNeedsHeaderAndRows(t *testing.T) {
	if _, err := buildImportPlan([][]string{{"foo", "bar"}, {"1", "2"}}, nil, nil); err == nil {
		t.Fatal("expected missing header error")
	}
	if _, err := buildImportPlan([][]string{{"SKU", "Name"}, {"A1", "Thing"}}, nil, nil); err == nil || !strings.Contains(err.Error(), "Category") {
		t.Fatalf("expected missing required columns error, got %v", err)
	}
	if _, err := buildImportPlan([][]string{header}, nil, nil); err == nil {
		t.Fatal("expected empty sheet error")
	}
}

func TestTemplateRoundTrip(t *testing.T) {
	data, err := buildImportTemplate([]model.Category{{Name: "Photo Frames"}})
	if err != nil {
		t.Fatal(err)
	}
	rows, err := readSpreadsheet("template.xlsx", data)
	if err != nil {
		t.Fatal(err)
	}
	// The untouched template is just the example row, so there is nothing to import.
	if _, err := buildImportPlan(rows, nil, nil); err == nil || !strings.Contains(err.Error(), "no products") {
		t.Fatalf("expected the untouched template to have no products, got %v", err)
	}

	f, _ := excelize.OpenReader(strings.NewReader(string(data)))
	_ = f.SetCellValue("Products", "A3", "N-1")
	_ = f.SetCellValue("Products", "B3", "Numbered")
	_ = f.SetCellValue("Products", "C3", "Photo Frames")
	_ = f.SetCellValue("Products", "D3", 1234.5)
	_ = f.SetCellValue("Products", "F3", 7)
	buf, _ := f.WriteToBuffer()
	rows, err = readSpreadsheet("filled.XLSX", buf.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	plan, err := buildImportPlan(rows, []model.Category{{Slug: "photo-frames"}}, nil)
	if err != nil || len(plan.Result.Errors) != 0 || len(plan.Rows) != 1 {
		t.Fatalf("filled template should import one row: %v %+v", err, plan)
	}
	if r := plan.Rows[0]; r.Price != 1234.5 || r.Stock != 7 {
		t.Fatalf("numbers read wrongly: %+v", r)
	}
}

func TestReadSpreadsheetFormats(t *testing.T) {
	rows, err := readSpreadsheet("p.csv", []byte("\xef\xbb\xbfSKU,Name,Category,Price\nA1,\"Thing, big\",Cat,10\n"))
	if err != nil || len(rows) != 2 || rows[1][1] != "Thing, big" || rows[0][0] != "SKU" {
		t.Fatalf("csv read wrongly: %v %q", err, rows)
	}
	for _, name := range []string{"p.xls", "p.pdf", "p"} {
		if _, err := readSpreadsheet(name, []byte("x")); err == nil {
			t.Errorf("%s should be rejected", name)
		}
	}
	if _, err := readSpreadsheet("p.xlsx", []byte("not a zip")); err == nil {
		t.Error("corrupt xlsx should be rejected")
	}
}

func TestBuildImportPlanImageFiles(t *testing.T) {
	hdr := []string{"SKU", "Name", "Category", "Selling Price", "Image Files", "Image URLs"}
	plan, err := buildImportPlan([][]string{
		hdr,
		{"P1", "Photo one", "Cat", "10", `IMG_1.JPG; C:\Users\me\Photos\IMG 2.png` + "\n" + "img_1.jpg", "https://a.test/x.jpg"},
	}, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(plan.Result.Errors) != 0 {
		t.Fatalf("unexpected errors %+v", plan.Result.Errors)
	}
	if got := plan.Rows[0].Files; len(got) != 2 || got[0] != "IMG_1.JPG" || got[1] != "IMG 2.png" {
		t.Fatalf("file names parsed wrongly: %q", got)
	}
	if len(plan.Result.ImageFiles) != 2 || plan.Result.ImageLinks != 1 {
		t.Fatalf("wrong photo counts: %+v", plan.Result)
	}

	for _, bad := range []string{"notes.txt", "a.jpg,b.jpg,c.jpg,d.jpg,e.jpg,f.jpg"} {
		plan, err := buildImportPlan([][]string{hdr, {"P1", "Photo one", "Cat", "10", bad, ""}}, nil, nil)
		if err != nil {
			t.Fatal(err)
		}
		if len(plan.Result.Errors) != 1 || plan.Result.Errors[0].Column != "Image Files" {
			t.Errorf("%q: expected an Image Files error, got %+v", bad, plan.Result.Errors)
		}
	}
}
