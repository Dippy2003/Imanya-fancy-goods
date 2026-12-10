package main

import (
	"context"
	"fmt"
	"log"
	"time"

	"distribution-management/internal/config"
	"distribution-management/internal/platform/database"
	"distribution-management/internal/platform/logger"
)

func main() {
	cfg, err := config.LoadConfig()
	if err != nil {
		log.Fatalf("Failed to load config: %v", err)
	}

	_, _ = logger.InitLogger(cfg.ServerEnv)

	fmt.Printf("Attempting connection to PostgreSQL:\n")
	fmt.Printf("  Host:     %s:%s\n", cfg.DBHost, cfg.DBPort)
	fmt.Printf("  User:     %s\n", cfg.DBUser)
	fmt.Printf("  Database: %s\n", cfg.DBName)
	fmt.Printf("  SSLMode:  %s\n\n", cfg.DBSSLMode)

	db, err := database.Connect(cfg)
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}
	defer db.SqlDB.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var version string
	if err := db.SqlDB.QueryRowContext(ctx, "SELECT version()").Scan(&version); err != nil {
		log.Fatalf("Failed to query database version: %v", err)
	}

	fmt.Printf("SUCCESS! Connected to PostgreSQL database.\nServer: %s\n\n", version)

	fmt.Println("Applying database migrations from ./migrations ...")
	if err := db.RunMigrations("./migrations"); err != nil {
		log.Fatalf("Migration error: %v", err)
	}

	fmt.Println("\nAll tables and seed data have been successfully created and verified!")
}
