package database_test

import (
	"os"
	"testing"

	"distribution-management/internal/testutil"

	"github.com/stretchr/testify/require"
)

const (
	seededAdminID          = "00000000-0000-0000-0000-000000000001"
	legacyAdminHash        = "$2a$10$m8P9pwu8VlUR3o.SJB/ur.UmmZ/XsGkXtC5Q6jp.kcZfB5EDdOlWW"
	disableLegacyAdminFile = "../../../migrations/000016_disable_legacy_bootstrap_admin.up.sql"
)

// TestLegacyAdminMigrationRerunsSafely re-applies 000016 (migrations run on every start) and checks
// it only touches the seeded administrator while it still has the legacy password. The fresh-database
// case is covered by cmd/bootstrap-admin's TestSeededAdminIsInactiveAfterMigrations.
// Everything runs in a transaction that is rolled back, so no rows are changed.
func TestLegacyAdminMigrationRerunsSafely(t *testing.T) {
	db := testutil.ConnectPostgresTestDB(t)
	migrationSQL, err := os.ReadFile(disableLegacyAdminFile)
	require.NoError(t, err)

	tx := db.DB.Begin()
	require.NoError(t, tx.Error)
	t.Cleanup(func() { tx.Rollback() })

	isActive := func() bool {
		var active bool
		require.NoError(t, tx.Raw("SELECT is_active FROM users WHERE id = ?", seededAdminID).Scan(&active).Error)
		return active
	}

	// Still on the legacy password: the migration turns the account off.
	require.NoError(t, tx.Exec("UPDATE users SET is_active = TRUE, password_hash = ? WHERE id = ?", legacyAdminHash, seededAdminID).Error)
	require.NoError(t, tx.Exec(string(migrationSQL)).Error)
	require.False(t, isActive(), "legacy seeded administrator was not disabled")

	// Password already replaced (e.g. by cmd/bootstrap-admin): a re-run must leave it active.
	require.NoError(t, tx.Exec("UPDATE users SET is_active = TRUE, password_hash = ? WHERE id = ?", "$2a$10$replacedreplacedreplacedreplacedreplacedreplacedrepla", seededAdminID).Error)
	require.NoError(t, tx.Exec(string(migrationSQL)).Error)
	require.True(t, isActive(), "migration disabled an administrator whose password had been changed")
}
