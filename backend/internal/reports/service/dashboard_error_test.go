package service_test

import (
	"context"
	"testing"

	"distribution-management/internal/reports/service"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func TestDashboardMetricsReturnsDatabaseErrorInsteadOfZeroValues(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open in-memory database: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("get in-memory database connection: %v", err)
	}
	t.Cleanup(func() {
		if err := sqlDB.Close(); err != nil {
			t.Errorf("close in-memory database: %v", err)
		}
	})

	metrics, err := service.NewReportService(db).GetDashboardMetrics(context.Background())
	if err == nil {
		t.Fatal("expected dashboard query failure when required tables are missing")
	}
	if metrics != nil {
		t.Fatalf("expected no dashboard response on query failure, got %+v", metrics)
	}
}
