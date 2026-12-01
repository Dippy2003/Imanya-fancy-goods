package service_test

import (
	"context"
	"testing"

	"distribution-management/internal/config"
	"distribution-management/internal/platform/database"
	"distribution-management/internal/reports/dto"
	"distribution-management/internal/reports/service"

	"github.com/google/uuid"
	"github.com/joho/godotenv"
	"github.com/stretchr/testify/require"
)

// The report queries use PostgreSQL-only SQL, so this test needs the database configured in
// backend/.env (or DB_* environment variables). It measures the reports, adds four orders with
// known statuses, measures again and checks the difference, then deletes its rows.
func TestReportsCountOrdersByStatus(t *testing.T) {
	_ = godotenv.Load("../../../.env")
	cfg, err := config.LoadConfig()
	if err != nil {
		t.Skip("Skipping PostgreSQL integration test: config unavailable")
	}
	db, err := database.Connect(cfg)
	if err != nil {
		t.Skipf("Skipping PostgreSQL integration test: database unreachable (%v)", err)
	}
	t.Cleanup(func() { _ = db.SqlDB.Close() })

	ctx := context.Background()
	svc := service.NewReportService(db.DB)
	// A large unit price keeps the test product at the top of "top products" even in a busy database.
	const price = 1_000_000.0
	suffix := uuid.NewString()[:8]
	productID := uuid.NewString()
	sku := "RPT-" + suffix
	productName := "Report Test Item " + suffix
	var categoryID int
	var orderIDs []string

	t.Cleanup(func() {
		for _, id := range orderIDs {
			db.Exec("DELETE FROM order_items WHERE order_id = ?", id)
			db.Exec("DELETE FROM orders WHERE id = ?", id)
		}
		db.Exec("DELETE FROM products WHERE id = ?", productID)
		if categoryID > 0 {
			db.Exec("DELETE FROM categories WHERE id = ?", categoryID)
		}
	})

	require.NoError(t, db.Raw(
		"INSERT INTO categories (name, slug, is_active) VALUES (?, ?, true) RETURNING id",
		"Report Test "+suffix, "report-test-"+suffix,
	).Scan(&categoryID).Error)
	require.NoError(t, db.Exec(
		`INSERT INTO products (id, category_id, sku, name, slug, unit_of_measure, selling_price, cost_price, is_active)
		 VALUES (?, ?, ?, ?, ?, 'UNIT', ?, 60, true)`,
		productID, categoryID, sku, productName, "report-test-item-"+suffix, price,
	).Error)

	before, err := svc.GetSalesReport(ctx, "all")
	require.NoError(t, err)
	beforeWeek, err := svc.GetSalesReport(ctx, "weekly")
	require.NoError(t, err)
	beforeDash, err := svc.GetDashboardMetrics(ctx)
	require.NoError(t, err)

	// status, quantity (order total is quantity × price)
	orders := []struct {
		status string
		qty    int
	}{{"PENDING", 1}, {"COMPLETED", 2}, {"CANCELLED", 3}, {"SHIPPED", 4}}
	for i, o := range orders {
		id := uuid.NewString()
		orderIDs = append(orderIDs, id)
		total := float64(o.qty) * price
		require.NoError(t, db.Exec(
			`INSERT INTO orders (id, order_number, is_guest, guest_name, guest_phone, status, payment_status, total_amount, delivery_address)
			 VALUES (?, ?, true, 'Report Tester', '0770000000', ?, 'PAYMENT_VERIFIED', ?, 'Test')`,
			id, "RPT-"+suffix+"-"+string(rune('A'+i)), o.status, total,
		).Error)
		require.NoError(t, db.Exec(
			`INSERT INTO order_items (id, order_id, product_id, product_sku, product_name, unit_price, quantity, subtotal)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			uuid.NewString(), id, productID, sku, productName, price, o.qty, total,
		).Error)
	}

	after, err := svc.GetSalesReport(ctx, "all")
	require.NoError(t, err)
	afterWeek, err := svc.GetSalesReport(ctx, "weekly")
	require.NoError(t, err)
	afterDash, err := svc.GetDashboardMetrics(ctx)
	require.NoError(t, err)

	checkSales := func(name string, b, a *dto.SalesReportResponse) {
		t.Helper()
		require.Equal(t, int64(4), a.TotalOrders-b.TotalOrders, "%s: total orders", name)
		require.Equal(t, int64(1), a.CompletedOrders-b.CompletedOrders, "%s: completed orders", name)
		require.Equal(t, int64(1), a.PendingOrders-b.PendingOrders, "%s: pending orders", name)
		// Sales revenue counts every non-cancelled order (pending 1 + completed 2 + shipped 4 units)
		require.InDelta(t, 7*price, a.TotalRevenue-b.TotalRevenue, 0.01, "%s: revenue", name)
		require.Equal(t, int64(7), a.TotalUnitsSold-b.TotalUnitsSold, "%s: units sold (cancelled excluded)", name)

		var found *dto.TopProductReportDTO
		for i := range a.TopProducts {
			if a.TopProducts[i].SKU == sku {
				found = &a.TopProducts[i]
			}
		}
		require.NotNil(t, found, "%s: test product should appear in top products", name)
		require.Equal(t, int64(7), found.Quantity, name)
		require.InDelta(t, 7*price, found.TotalSales, 0.01, name)
	}
	checkSales("all", before, after)
	checkSales("weekly", beforeWeek, afterWeek)

	// Dashboard: shipped and completed orders are earned volume; pending is tracked separately
	require.Equal(t, int64(4), afterDash.TotalOrders-beforeDash.TotalOrders)
	require.Equal(t, int64(1), afterDash.PendingOrders-beforeDash.PendingOrders)
	require.Equal(t, int64(1), afterDash.CompletedOrders-beforeDash.CompletedOrders)
	require.InDelta(t, 6*price, afterDash.TotalOrderVolume-beforeDash.TotalOrderVolume, 0.01, "completed 2 + shipped 4 units")
	require.InDelta(t, 1*price, afterDash.PendingOrderVolume-beforeDash.PendingOrderVolume, 0.01)
	require.Equal(t, int64(1), afterDash.OrdersByStatus["SHIPPED"]-beforeDash.OrdersByStatus["SHIPPED"])
}
