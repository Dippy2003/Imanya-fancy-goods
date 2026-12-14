package database

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"distribution-management/internal/config"
	"distribution-management/internal/platform/logger"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"
)

type DB struct {
	*gorm.DB
	SqlDB *sql.DB
}

func Connect(cfg *config.Config) (*DB, error) {
	return connect(cfg.GetDSN())
}

func ConnectWithDSN(dsn string) (*DB, error) {
	return connect(dsn)
}

func connect(dsn string) (*DB, error) {
	logMode := gormlogger.Warn
	gormConfig := &gorm.Config{
		Logger:      gormlogger.Default.LogMode(logMode),
		PrepareStmt: true,
	}

	db, err := gorm.Open(postgres.Open(dsn), gormConfig)
	if err != nil {
		return nil, fmt.Errorf("failed to connect to postgresql database: %w", err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("failed to get sql.DB handle: %w", err)
	}

	// Connection Pool Tuning
	sqlDB.SetMaxIdleConns(15)
	sqlDB.SetMaxOpenConns(50)
	sqlDB.SetConnMaxLifetime(time.Hour)
	sqlDB.SetConnMaxIdleTime(10 * time.Minute)

	// Verify connection
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := sqlDB.PingContext(ctx); err != nil {
		return nil, fmt.Errorf("database ping check failed: %w", err)
	}

	if logger.Log != nil {
		logger.Log.Info("Successfully established connection to PostgreSQL database")
	}

	return &DB{DB: db, SqlDB: sqlDB}, nil
}

// migrationLockID is the Postgres advisory lock key that lets only one process
// apply migrations at a time (for example two instances starting together).
const migrationLockID int64 = 4820513

// RunMigrations applies the .up.sql files in migrationsPath in name order.
// Each file runs once: it is applied in a transaction together with a row in
// schema_migrations, and files already recorded there are skipped on later starts.
// A database that predates schema_migrations has every file applied once more,
// as every start used to do, and recorded.
func (d *DB) RunMigrations(migrationsPath string) error {
	// Fallback to backend/migrations if relative path is from repository root
	if _, err := os.Stat(migrationsPath); os.IsNotExist(err) {
		if _, altErr := os.Stat(filepath.Join("backend", migrationsPath)); altErr == nil {
			migrationsPath = filepath.Join("backend", migrationsPath)
		} else if _, altErr2 := os.Stat("./backend/migrations"); altErr2 == nil {
			migrationsPath = "./backend/migrations"
		}
	}

	logger.Log.Infof("Executing SQL migrations from directory: %s", migrationsPath)

	entries, err := os.ReadDir(migrationsPath)
	if err != nil {
		return fmt.Errorf("unable to read migrations directory: %w", err)
	}

	var upFiles []string
	for _, entry := range entries {
		if !entry.IsDir() && strings.HasSuffix(entry.Name(), ".up.sql") {
			upFiles = append(upFiles, entry.Name())
		}
	}
	sort.Strings(upFiles)

	ctx := context.Background()

	// The advisory lock belongs to one session, so all the work uses one connection.
	conn, err := d.SqlDB.Conn(ctx)
	if err != nil {
		return fmt.Errorf("failed to get a connection for migrations: %w", err)
	}
	defer conn.Close()

	if _, err := conn.ExecContext(ctx, "SELECT pg_advisory_lock($1)", migrationLockID); err != nil {
		return fmt.Errorf("failed to take the migration lock: %w", err)
	}
	defer func() {
		_, _ = conn.ExecContext(context.Background(), "SELECT pg_advisory_unlock($1)", migrationLockID)
	}()

	if _, err := conn.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS schema_migrations (
		filename   TEXT PRIMARY KEY,
		checksum   TEXT NOT NULL,
		applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
	)`); err != nil {
		return fmt.Errorf("failed to create schema_migrations table: %w", err)
	}

	applied, err := loadAppliedMigrations(ctx, conn)
	if err != nil {
		return err
	}

	appliedNow := 0
	for _, file := range upFiles {
		content, err := os.ReadFile(filepath.Join(migrationsPath, file))
		if err != nil {
			return fmt.Errorf("failed to read migration file %s: %w", file, err)
		}
		sum := sha256.Sum256(content)
		checksum := hex.EncodeToString(sum[:])

		if recorded, ok := applied[file]; ok {
			if recorded != checksum {
				logger.Log.Warnf("Migration %s was edited after it was applied; the change is not re-run. Put schema changes in a new migration file.", file)
			}
			continue
		}

		logger.Log.Infof("Applying migration: %s", file)
		if err := applyMigration(ctx, conn, file, string(content), checksum); err != nil {
			return err
		}
		appliedNow++
	}

	logger.Log.Infof("All database migrations applied successfully (%d new, %d already applied)", appliedNow, len(upFiles)-appliedNow)
	return nil
}

func loadAppliedMigrations(ctx context.Context, conn *sql.Conn) (map[string]string, error) {
	rows, err := conn.QueryContext(ctx, "SELECT filename, checksum FROM schema_migrations")
	if err != nil {
		return nil, fmt.Errorf("failed to read schema_migrations: %w", err)
	}
	defer rows.Close()

	applied := make(map[string]string)
	for rows.Next() {
		var filename, checksum string
		if err := rows.Scan(&filename, &checksum); err != nil {
			return nil, fmt.Errorf("failed to read schema_migrations: %w", err)
		}
		applied[filename] = checksum
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("failed to read schema_migrations: %w", err)
	}
	return applied, nil
}

// applyMigration runs one file and records it in the same transaction, so a
// failed file leaves neither its changes nor a record behind.
func applyMigration(ctx context.Context, conn *sql.Conn, file, content, checksum string) error {
	tx, err := conn.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("migration %s failed to start a transaction: %w", file, err)
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx, content); err != nil {
		return fmt.Errorf("migration %s failed to execute: %w", file, err)
	}
	if _, err := tx.ExecContext(ctx,
		"INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)", file, checksum); err != nil {
		return fmt.Errorf("migration %s failed to record: %w", file, err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("migration %s failed to commit: %w", file, err)
	}
	return nil
}
