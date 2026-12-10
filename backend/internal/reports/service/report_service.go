package service

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"distribution-management/internal/reports/dto"

	"gorm.io/gorm"
)

type ReportService interface {
	GetDashboardMetrics(ctx context.Context) (*dto.DashboardMetricsResponse, error)
	GetSalesReport(ctx context.Context, period string) (*dto.SalesReportResponse, error)
}

type reportService struct {
	db *gorm.DB
}

func NewReportService(db *gorm.DB) ReportService {
	return &reportService{db: db}
}

func (s *reportService) GetDashboardMetrics(ctx context.Context) (*dto.DashboardMetricsResponse, error) {
	var (
		totalProducts       int64
		totalCategories     int64
		totalInventoryUnits int64
		lowStockCount       int64
		outOfStockCount     int64
		inventoryValuation  float64
		totalOrders         int64
		totalVolume         float64
		pendingVolume       float64
		totalCustomers      int64
		totalSuppliers      int64
		totalPurchaseOrders int64
		pendingPOs          int64
		statusCounts        = make(map[string]int64)
		recentOrders        = make([]dto.RecentOrderDTO, 0)
	)

	var wg sync.WaitGroup
	wg.Add(6)
	queryErrors := make(chan error, 6)

	// 1. Catalog counts
	go func() {
		defer wg.Done()
		if err := s.db.WithContext(ctx).Table("products").Where("is_active = true").Count(&totalProducts).Error; err != nil {
			queryErrors <- fmt.Errorf("count active products: %w", err)
			return
		}
		if err := s.db.WithContext(ctx).Table("categories").Where("is_active = true").Count(&totalCategories).Error; err != nil {
			queryErrors <- fmt.Errorf("count active categories: %w", err)
		}
	}()

	// 2. Consolidated inventory stock & valuation query
	go func() {
		defer wg.Done()
		var invAgg struct {
			TotalUnits int64
			LowStock   int64
			OutOfStock int64
			Valuation  float64
		}
		if err := s.db.WithContext(ctx).Table("product_stock").
			Joins("JOIN products ON products.id = product_stock.product_id AND products.deleted_at IS NULL").
			Select(`
				COALESCE(SUM(product_stock.current_stock), 0) AS total_units,
				COUNT(*) FILTER (WHERE (product_stock.current_stock - product_stock.allocated_stock) <= product_stock.low_stock_threshold) AS low_stock,
				COUNT(*) FILTER (WHERE product_stock.current_stock = 0) AS out_of_stock,
				COALESCE(SUM(product_stock.current_stock * products.cost_price), 0) AS valuation
			`).
			Scan(&invAgg).Error; err != nil {
			queryErrors <- fmt.Errorf("aggregate inventory metrics: %w", err)
			return
		}
		totalInventoryUnits = invAgg.TotalUnits
		lowStockCount = invAgg.LowStock
		outOfStockCount = invAgg.OutOfStock
		inventoryValuation = invAgg.Valuation
	}()

	// 3. Consolidated orders volume & status breakdown
	go func() {
		defer wg.Done()
		type statusGroup struct {
			Status string
			Count  int64
			Volume float64
		}
		var groups []statusGroup
		if err := s.db.WithContext(ctx).Table("orders").
			Select("status, COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS volume").
			Group("status").
			Scan(&groups).Error; err != nil {
			queryErrors <- fmt.Errorf("aggregate order metrics: %w", err)
			return
		}
		for _, g := range groups {
			statusCounts[g.Status] = g.Count
			totalOrders += g.Count
			switch g.Status {
			case "CONFIRMED", "PROCESSING", "SHIPPED", "COMPLETED", "DELIVERED":
				totalVolume += g.Volume
			case "PENDING":
				pendingVolume += g.Volume
			}
		}
	}()

	// 4. Customers & Suppliers counts
	go func() {
		defer wg.Done()
		if err := s.db.WithContext(ctx).Table("customers").Where("is_active = true").Count(&totalCustomers).Error; err != nil {
			queryErrors <- fmt.Errorf("count active customers: %w", err)
			return
		}
		if err := s.db.WithContext(ctx).Table("suppliers").Where("is_active = true").Count(&totalSuppliers).Error; err != nil {
			queryErrors <- fmt.Errorf("count active suppliers: %w", err)
		}
	}()

	// 5. Consolidated Purchase Orders query
	go func() {
		defer wg.Done()
		var poAgg struct {
			Total   int64
			Pending int64
		}
		if err := s.db.WithContext(ctx).Table("purchase_orders").
			Select(`
				COUNT(*) AS total,
				COUNT(*) FILTER (WHERE status IN ('DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED')) AS pending
			`).
			Scan(&poAgg).Error; err != nil {
			queryErrors <- fmt.Errorf("aggregate purchase order metrics: %w", err)
			return
		}
		totalPurchaseOrders = poAgg.Total
		pendingPOs = poAgg.Pending
	}()

	// 6. Recent orders (supporting both guest and registered orders)
	go func() {
		defer wg.Done()
		type recentOrderRaw struct {
			ID          string
			OrderNumber string
			CustName    string
			TotalAmount float64
			Status      string
			CreatedAt   string
		}
		var recentRaw []recentOrderRaw
		if err := s.db.WithContext(ctx).Table("orders").
			Select("orders.id, orders.order_number, COALESCE(NULLIF(orders.guest_name, ''), customers.name, 'Guest') as cust_name, orders.total_amount, orders.status, TO_CHAR(orders.created_at, 'YYYY-MM-DD HH24:MI') as created_at").
			Joins("LEFT JOIN customers ON customers.id = orders.customer_id").
			Order("orders.created_at DESC").
			Limit(5).
			Scan(&recentRaw).Error; err != nil {
			queryErrors <- fmt.Errorf("load recent orders: %w", err)
			return
		}
		for _, r := range recentRaw {
			recentOrders = append(recentOrders, dto.RecentOrderDTO{
				ID:          r.ID,
				OrderNumber: r.OrderNumber,
				Customer:    r.CustName,
				TotalAmount: r.TotalAmount,
				Status:      r.Status,
				CreatedAt:   r.CreatedAt,
			})
		}
	}()

	wg.Wait()
	close(queryErrors)
	var dashboardErrors []error
	for err := range queryErrors {
		dashboardErrors = append(dashboardErrors, err)
	}
	if err := errors.Join(dashboardErrors...); err != nil {
		return nil, fmt.Errorf("load dashboard metrics: %w", err)
	}
	activeSuppliers := totalSuppliers

	// Low stock items
	type lowStockRaw struct {
		ProductID         string
		Name              string
		SKU               string
		AvailableStock    int
		LowStockThreshold int
	}
	var rawLow []lowStockRaw
	if err := s.db.WithContext(ctx).Table("product_stock").
		Select("product_stock.product_id, products.name, products.sku, (product_stock.current_stock - product_stock.allocated_stock) as available_stock, product_stock.low_stock_threshold").
		Joins("JOIN products ON products.id = product_stock.product_id AND products.deleted_at IS NULL").
		Where("(product_stock.current_stock - product_stock.allocated_stock) <= product_stock.low_stock_threshold").
		Order("available_stock ASC").
		Limit(5).
		Scan(&rawLow).Error; err != nil {
		return nil, fmt.Errorf("load low-stock alerts: %w", err)
	}

	lowStockAlerts := make([]dto.LowStockDTO, 0)
	for _, l := range rawLow {
		lowStockAlerts = append(lowStockAlerts, dto.LowStockDTO{
			ProductID:         l.ProductID,
			ProductName:       l.Name,
			SKU:               l.SKU,
			AvailableStock:    l.AvailableStock,
			LowStockThreshold: l.LowStockThreshold,
		})
	}

	// 7-Day sales and revenue breakdown for live dashboard diagrams
	type dailyRaw struct {
		Date        string
		Orders      int64
		Revenue     float64
		GrossDemand float64
	}
	var rawDailies []dailyRaw
	if err := s.db.WithContext(ctx).Table("orders").
		Select("TO_CHAR(created_at, 'YYYY-MM-DD') as date, COUNT(*) as orders, COALESCE(SUM(CASE WHEN status IN ('CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED', 'DELIVERED') THEN total_amount ELSE 0 END), 0) as revenue, COALESCE(SUM(total_amount), 0) as gross_demand").
		Where("created_at >= NOW() - INTERVAL '7 days'").
		Where("status != 'CANCELLED'").
		Group("TO_CHAR(created_at, 'YYYY-MM-DD')").
		Order("date ASC").
		Scan(&rawDailies).Error; err != nil {
		return nil, fmt.Errorf("load weekly sales: %w", err)
	}

	dailyMap := make(map[string]dailyRaw)
	for _, d := range rawDailies {
		dailyMap[d.Date] = d
	}

	weeklySales := make([]dto.DailySalesDTO, 0, 7)
	nowTime := time.Now()
	for i := 6; i >= 0; i-- {
		dayStr := nowTime.AddDate(0, 0, -i).Format("2006-01-02")
		if d, exists := dailyMap[dayStr]; exists {
			weeklySales = append(weeklySales, dto.DailySalesDTO{
				Date:        dayStr,
				Orders:      d.Orders,
				Revenue:     d.Revenue,
				GrossDemand: d.GrossDemand,
			})
		} else {
			weeklySales = append(weeklySales, dto.DailySalesDTO{
				Date:        dayStr,
				Orders:      0,
				Revenue:     0,
				GrossDemand: 0,
			})
		}
	}

	return &dto.DashboardMetricsResponse{
		TotalProducts:       totalProducts,
		TotalCategories:     totalCategories,
		TotalInventoryUnits: totalInventoryUnits,
		LowStockCount:       lowStockCount,
		OutOfStockCount:     outOfStockCount,
		TotalOrders:         totalOrders,
		PendingOrders:       statusCounts["PENDING"],
		ProcessingOrders:    statusCounts["PROCESSING"],
		CompletedOrders:     statusCounts["DELIVERED"] + statusCounts["COMPLETED"],
		TotalOrderVolume:    totalVolume,
		PendingOrderVolume:  pendingVolume,
		InventoryValuation:  inventoryValuation,
		TotalCustomers:      totalCustomers,
		TotalSuppliers:      totalSuppliers,
		ActiveSuppliers:     activeSuppliers,
		TotalPurchaseOrders: totalPurchaseOrders,
		PendingPOs:          pendingPOs,
		OrdersByStatus:      statusCounts,
		RecentOrders:        recentOrders,
		LowStockAlerts:      lowStockAlerts,
		WeeklySales:         weeklySales,
	}, nil
}

func (s *reportService) GetSalesReport(ctx context.Context, period string) (*dto.SalesReportResponse, error) {
	now := time.Now()
	var startDate time.Time
	endDate := now

	// since is the interval for the period; empty means all time.
	since := ""
	switch period {
	case "weekly":
		startDate = now.AddDate(0, 0, -7)
		since = "7 days"
	case "monthly":
		startDate = now.AddDate(0, -1, 0)
		since = "30 days"
	default:
		period = "all"
		startDate = now.AddDate(-1, 0, 0)
	}
	// inPeriod filters on the given created_at column. Queries that join order_items need the
	// table-qualified column; an unqualified "1=1" filter used to become "orders.1=1" there.
	inPeriod := func(q *gorm.DB, column string) *gorm.DB {
		if since == "" {
			return q
		}
		return q.Where(column + " >= NOW() - INTERVAL '" + since + "'")
	}
	orders := func() *gorm.DB { return inPeriod(s.db.WithContext(ctx).Table("orders"), "created_at") }

	// Revenue & order counts
	var totalRevenue float64
	if err := orders().Where("status != 'CANCELLED'").Select("COALESCE(SUM(total_amount), 0)").Scan(&totalRevenue).Error; err != nil {
		return nil, fmt.Errorf("sales report revenue: %w", err)
	}

	var totalOrders, completedOrders, pendingOrders, cancelledOrders int64
	if err := orders().Count(&totalOrders).Error; err != nil {
		return nil, fmt.Errorf("sales report order count: %w", err)
	}
	if err := orders().Where("status = 'COMPLETED'").Count(&completedOrders).Error; err != nil {
		return nil, fmt.Errorf("sales report completed count: %w", err)
	}
	if err := orders().Where("status = 'PENDING'").Count(&pendingOrders).Error; err != nil {
		return nil, fmt.Errorf("sales report pending count: %w", err)
	}
	if err := orders().Where("status = 'CANCELLED'").Count(&cancelledOrders).Error; err != nil {
		return nil, fmt.Errorf("sales report cancelled count: %w", err)
	}

	// Average over the same (non-cancelled) orders the revenue is summed over
	var avgOrder float64
	if paying := totalOrders - cancelledOrders; paying > 0 {
		avgOrder = totalRevenue / float64(paying)
	}

	// Total units sold
	var totalUnits int64
	if err := inPeriod(s.db.WithContext(ctx).Table("order_items").
		Joins("JOIN orders ON orders.id = order_items.order_id"), "orders.created_at").
		Where("orders.status != 'CANCELLED'").
		Select("COALESCE(SUM(order_items.quantity), 0)").
		Scan(&totalUnits).Error; err != nil {
		return nil, fmt.Errorf("sales report units: %w", err)
	}

	// Top selling products
	type topRaw struct {
		ProductName string
		SKU         string
		Quantity    int64
		TotalSales  float64
	}
	var rawTops []topRaw
	if err := inPeriod(s.db.WithContext(ctx).Table("order_items").
		Select("order_items.product_name, products.sku, SUM(order_items.quantity) as quantity, SUM(order_items.subtotal) as total_sales").
		Joins("JOIN orders ON orders.id = order_items.order_id").
		Joins("LEFT JOIN products ON products.id = order_items.product_id"), "orders.created_at").
		Where("orders.status != 'CANCELLED'").
		Group("order_items.product_name, products.sku").
		Order("total_sales DESC").
		Limit(10).
		Scan(&rawTops).Error; err != nil {
		return nil, fmt.Errorf("sales report top products: %w", err)
	}

	var topProducts []dto.TopProductReportDTO
	for _, t := range rawTops {
		sku := t.SKU
		if sku == "" {
			sku = "—"
		}
		topProducts = append(topProducts, dto.TopProductReportDTO{
			ProductName: t.ProductName,
			SKU:         sku,
			Quantity:    t.Quantity,
			TotalSales:  t.TotalSales,
		})
	}

	// Daily sales breakdown
	type dailyRaw struct {
		Date    string
		Orders  int64
		Revenue float64
	}
	var rawDailies []dailyRaw
	if err := orders().
		Select("TO_CHAR(created_at, 'YYYY-MM-DD') as date, COUNT(*) as orders, COALESCE(SUM(total_amount), 0) as revenue").
		Where("status != 'CANCELLED'").
		Group("TO_CHAR(created_at, 'YYYY-MM-DD')").
		Order("date ASC").
		Scan(&rawDailies).Error; err != nil {
		return nil, fmt.Errorf("sales report daily breakdown: %w", err)
	}

	var dailySales []dto.DailySalesDTO
	for _, d := range rawDailies {
		dailySales = append(dailySales, dto.DailySalesDTO{
			Date:    d.Date,
			Orders:  d.Orders,
			Revenue: d.Revenue,
		})
	}

	return &dto.SalesReportResponse{
		Period:          period,
		StartDate:       startDate.Format("2006-01-02"),
		EndDate:         endDate.Format("2006-01-02"),
		TotalRevenue:    totalRevenue,
		TotalOrders:     totalOrders,
		CompletedOrders: completedOrders,
		PendingOrders:   pendingOrders,
		AverageOrder:    avgOrder,
		TotalUnitsSold:  totalUnits,
		TopProducts:     topProducts,
		DailySales:      dailySales,
	}, nil
}
