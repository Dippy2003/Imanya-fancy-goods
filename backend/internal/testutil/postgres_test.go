package testutil

import (
	"strings"
	"testing"
)

func TestValidatePostgresTestDSNRequiresOptInAndDedicatedDatabase(t *testing.T) {
	tests := []struct {
		name        string
		dsn         string
		wantErrText string
	}{
		{
			name:        "missing opt-in",
			dsn:         "postgres://localhost/imanya_test",
			wantErrText: "RUN_POSTGRES_INTEGRATION_TESTS=1",
		},
		{
			name:        "missing URL",
			wantErrText: "TEST_DATABASE_URL is required",
		},
		{
			name:        "non-PostgreSQL URL",
			dsn:         "mysql://localhost/shop_test",
			wantErrText: "valid PostgreSQL connection URL",
		},
		{
			name:        "shared database name",
			dsn:         "postgres://localhost/distribution_management",
			wantErrText: "ends with _test",
		},
		{
			name:        "remote host",
			dsn:         "postgres://example.test/imanya_test",
			wantErrText: "local PostgreSQL instance",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			enabled := "1"
			if tt.name == "missing opt-in" {
				enabled = ""
			}
			_, err := validatePostgresTestDSN(enabled, tt.dsn)
			if err == nil || !strings.Contains(err.Error(), tt.wantErrText) {
				t.Fatalf("validatePostgresTestDSN() error = %v, want text %q", err, tt.wantErrText)
			}
		})
	}
}

func TestValidatePostgresTestDSNAcceptsLocalDedicatedDatabase(t *testing.T) {
	const dsn = "postgres://test-user:test-password@localhost:5432/imanya_test?sslmode=disable"
	got, err := validatePostgresTestDSN("1", dsn)
	if err != nil {
		t.Fatalf("validatePostgresTestDSN() error = %v", err)
	}
	if got != dsn {
		t.Fatalf("validatePostgresTestDSN() = %q, want original URL", got)
	}
}
