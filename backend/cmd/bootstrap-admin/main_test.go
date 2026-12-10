package main

import (
	"strings"
	"testing"

	"distribution-management/internal/testutil"
	userModel "distribution-management/internal/users/model"
)

func TestValidateBootstrapPassword(t *testing.T) {
	tests := []struct {
		name        string
		password    string
		wantErrText string
	}{
		{name: "missing", wantErrText: "12 to 72"},
		{name: "too short", password: "short", wantErrText: "12 to 72"},
		{name: "too long", password: strings.Repeat("x", 73), wantErrText: "12 to 72"},
		{name: "known legacy password", password: "Admin@123456", wantErrText: "legacy public password"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := validateBootstrapPassword(tt.password)
			if err == nil || !strings.Contains(err.Error(), tt.wantErrText) {
				t.Fatalf("validateBootstrapPassword() error = %v, want text %q", err, tt.wantErrText)
			}
		})
	}

	if err := validateBootstrapPassword("Random-private-passphrase-2026"); err != nil {
		t.Fatalf("validateBootstrapPassword() rejected valid private password: %v", err)
	}
}

func TestSeededAdminIsInactiveAfterMigrations(t *testing.T) {
	db := testutil.ConnectPostgresTestDB(t)

	var admin userModel.User
	if err := db.DB.Where("id = ?", seededAdminID).Take(&admin).Error; err != nil {
		t.Fatalf("load seeded administrator from migrated test database: %v", err)
	}
	if admin.IsActive {
		t.Fatal("seeded administrator is active after migrations; public bootstrap credentials may still work")
	}
}
