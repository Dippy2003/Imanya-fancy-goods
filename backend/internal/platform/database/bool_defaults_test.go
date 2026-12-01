package database_test

import (
	"testing"

	"distribution-management/internal/config"
	customerModel "distribution-management/internal/customers/model"
	"distribution-management/internal/platform/database"
	"distribution-management/internal/platform/logger"
	supplierModel "distribution-management/internal/suppliers/model"
	userModel "distribution-management/internal/users/model"

	"github.com/google/uuid"
	"github.com/joho/godotenv"
	"github.com/stretchr/testify/require"
)

// TestFalseBooleansArePersisted guards against GORM `default:true` tags: with such a tag GORM
// omits a false value on INSERT and the column default (true) is stored instead.
// Everything runs in a transaction that is rolled back, so no rows are left behind.
func TestFalseBooleansArePersisted(t *testing.T) {
	_ = godotenv.Load("../../../.env")
	cfg, err := config.LoadConfig()
	require.NoError(t, err)
	_, err = logger.InitLogger("test")
	require.NoError(t, err)

	db, err := database.Connect(cfg)
	require.NoError(t, err)
	t.Cleanup(func() {
		if sqlDB, err := db.DB.DB(); err == nil {
			_ = sqlDB.Close()
		}
	})

	tx := db.DB.Begin()
	require.NoError(t, tx.Error)
	t.Cleanup(func() { tx.Rollback() })

	suffix := uuid.NewString()[:8]

	supplier := &supplierModel.Supplier{Name: "Inactive Supplier " + suffix, IsActive: false}
	require.NoError(t, tx.Create(supplier).Error)

	user := &userModel.User{
		RoleID:       4,
		Username:     "inactive-" + suffix,
		Email:        "inactive-" + suffix + "@example.test",
		PasswordHash: "x",
		FirstName:    "Inactive",
		LastName:     "User",
		IsActive:     false,
	}
	require.NoError(t, tx.Create(user).Error)

	customer := &customerModel.Customer{
		UserID:                    &user.ID,
		Name:                      "Inactive Customer " + suffix,
		Phone:                     "0700" + suffix[:6],
		MembershipTier:            "BRONZE",
		DeliverySameAsResidential: false,
		IsActive:                  false,
	}
	require.NoError(t, tx.Create(customer).Error)

	var supplierActive, userActive, customerActive, sameAsResidential bool
	require.NoError(t, tx.Raw("SELECT is_active FROM suppliers WHERE id = ?", supplier.ID).Scan(&supplierActive).Error)
	require.NoError(t, tx.Raw("SELECT is_active FROM users WHERE id = ?", user.ID).Scan(&userActive).Error)
	require.NoError(t, tx.Raw("SELECT is_active, delivery_same_as_residential FROM customers WHERE id = ?", customer.ID).
		Row().Scan(&customerActive, &sameAsResidential))

	require.False(t, supplierActive, "inactive supplier was stored as active")
	require.False(t, userActive, "inactive user was stored as active")
	require.False(t, customerActive, "inactive customer was stored as active")
	require.False(t, sameAsResidential, "separate delivery address flag was stored as same-as-residential")
}
