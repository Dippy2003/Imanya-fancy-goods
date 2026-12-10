package testutil

import (
	"fmt"
	"net/url"
	"os"
	"strings"
	"testing"

	"distribution-management/internal/platform/database"
)

const (
	runPostgresIntegrationTests = "RUN_POSTGRES_INTEGRATION_TESTS"
	testDatabaseURL             = "TEST_DATABASE_URL"
)

func ConnectPostgresTestDB(t *testing.T) *database.DB {
	t.Helper()
	if os.Getenv(runPostgresIntegrationTests) != "1" {
		t.Skip("PostgreSQL integration test disabled; set RUN_POSTGRES_INTEGRATION_TESTS=1 to opt in")
	}

	dsn, err := validatePostgresTestDSN(os.Getenv(runPostgresIntegrationTests), os.Getenv(testDatabaseURL))
	if err != nil {
		t.Fatal(err)
	}
	db, err := database.ConnectWithDSN(dsn)
	if err != nil {
		t.Fatalf("connect to dedicated PostgreSQL test database: %v", err)
	}
	t.Cleanup(func() {
		if err := db.SqlDB.Close(); err != nil {
			t.Errorf("close dedicated PostgreSQL test database: %v", err)
		}
	})
	return db
}

func validatePostgresTestDSN(enabled, dsn string) (string, error) {
	if enabled != "1" {
		return "", fmt.Errorf("PostgreSQL integration tests require %s=1", runPostgresIntegrationTests)
	}
	if strings.TrimSpace(dsn) == "" {
		return "", fmt.Errorf("%s is required for PostgreSQL integration tests", testDatabaseURL)
	}
	parsed, err := url.Parse(dsn)
	if err != nil || (parsed.Scheme != "postgres" && parsed.Scheme != "postgresql") || parsed.Host == "" {
		return "", fmt.Errorf("%s must be a valid PostgreSQL connection URL", testDatabaseURL)
	}
	databaseName := strings.TrimPrefix(parsed.Path, "/")
	if databaseName == "" || strings.Contains(databaseName, "/") || !strings.HasSuffix(strings.ToLower(databaseName), "_test") {
		return "", fmt.Errorf("%s must target a dedicated database whose name ends with _test", testDatabaseURL)
	}
	host := strings.ToLower(parsed.Hostname())
	if host != "localhost" && host != "127.0.0.1" && host != "::1" {
		return "", fmt.Errorf("%s must connect to a local PostgreSQL instance", testDatabaseURL)
	}
	return parsed.String(), nil
}
