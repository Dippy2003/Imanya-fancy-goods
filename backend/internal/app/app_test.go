package app

import (
	"errors"
	"strings"
	"testing"
)

type migrationRunnerFunc func(string) error

func (f migrationRunnerFunc) RunMigrations(path string) error {
	return f(path)
}

func TestApplyRequiredMigrationsStopsStartupOnFailure(t *testing.T) {
	migrationErr := errors.New("migration failed")
	runner := migrationRunnerFunc(func(path string) error {
		if path != "./migrations" {
			t.Fatalf("unexpected migration path %q", path)
		}
		return migrationErr
	})

	err := applyRequiredMigrations(runner, "./migrations")
	if !errors.Is(err, migrationErr) {
		t.Fatalf("applyRequiredMigrations() error = %v, want wrapped migration error", err)
	}
	if !strings.Contains(err.Error(), "refusing to start application") {
		t.Fatalf("applyRequiredMigrations() error = %v, want startup refusal", err)
	}
}

func TestApplyRequiredMigrationsAllowsSuccessfulStartup(t *testing.T) {
	runner := migrationRunnerFunc(func(string) error { return nil })
	if err := applyRequiredMigrations(runner, "./migrations"); err != nil {
		t.Fatalf("applyRequiredMigrations() error = %v", err)
	}
}
