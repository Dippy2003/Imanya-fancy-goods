package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"os"
	"time"

	"distribution-management/internal/config"
	"distribution-management/internal/platform/database"
	"distribution-management/internal/platform/logger"
	userModel "distribution-management/internal/users/model"

	"golang.org/x/crypto/bcrypt"
)

const (
	seededAdminID       = "00000000-0000-0000-0000-000000000001"
	seededAdminRoleID   = 1
	legacyAdminHash     = "$2a$10$m8P9pwu8VlUR3o.SJB/ur.UmmZ/XsGkXtC5Q6jp.kcZfB5EDdOlWW"
	adminPasswordEnvKey = "BOOTSTRAP_ADMIN_PASSWORD"
)

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	cfg, err := config.LoadConfig()
	if err != nil {
		return fmt.Errorf("load database configuration: %w", err)
	}

	password := os.Getenv(adminPasswordEnvKey)
	if err := validateBootstrapPassword(password); err != nil {
		return err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("hash bootstrap administrator password: %w", err)
	}

	_, err = logger.InitLogger(cfg.ServerEnv)
	if err != nil {
		return fmt.Errorf("initialize logger: %w", err)
	}
	db, err := database.Connect(cfg)
	if err != nil {
		return fmt.Errorf("connect to database: %w", err)
	}
	defer func() {
		_ = db.SqlDB.Close()
	}()

	if err := db.RunMigrations("./migrations"); err != nil {
		return fmt.Errorf("apply required migrations before bootstrapping administrator: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	result := db.DB.WithContext(ctx).Model(&userModel.User{}).
		Where("id = ? AND role_id = ? AND is_active = FALSE", seededAdminID, seededAdminRoleID).
		Updates(map[string]interface{}{
			"password_hash": string(hash),
			"is_active":     true,
		})
	if result.Error != nil {
		return fmt.Errorf("activate bootstrap administrator: %w", result.Error)
	}
	if result.RowsAffected != 1 {
		return errors.New("the inactive seeded administrator was not found; refusing to create or alter another account")
	}

	fmt.Println("Bootstrap administrator activated. Remove BOOTSTRAP_ADMIN_PASSWORD from the environment.")
	return nil
}

func validateBootstrapPassword(password string) error {
	if len(password) < 12 || len(password) > 72 {
		return errors.New("BOOTSTRAP_ADMIN_PASSWORD must contain 12 to 72 bytes")
	}
	if bcrypt.CompareHashAndPassword([]byte(legacyAdminHash), []byte(password)) == nil {
		return errors.New("BOOTSTRAP_ADMIN_PASSWORD must not use the legacy public password")
	}
	return nil
}
