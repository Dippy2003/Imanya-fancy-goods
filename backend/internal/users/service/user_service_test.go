package service_test

import (
	"context"
	"testing"

	auditRepo "distribution-management/internal/audit/repository"
	auditSvc "distribution-management/internal/audit/service"
	"distribution-management/internal/users/dto"
	"distribution-management/internal/users/model"
	"distribution-management/internal/users/repository"
	"distribution-management/internal/users/service"

	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/require"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

func newUserTestEnv(t *testing.T) (service.UserService, *gorm.DB) {
	t.Helper()
	db, err := gorm.Open(sqlite.Open("file:"+t.Name()+"?mode=memory&cache=shared"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.Exec(`
		CREATE TABLE roles (id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, description TEXT, created_at DATETIME);
		CREATE TABLE users (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), role_id INTEGER NOT NULL,
			username TEXT UNIQUE NOT NULL, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
			first_name TEXT NOT NULL, last_name TEXT NOT NULL, is_active BOOLEAN NOT NULL, email_verified BOOLEAN NOT NULL DEFAULT FALSE,
			created_at DATETIME, updated_at DATETIME);
		CREATE TABLE audit_logs (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), user_id TEXT, action TEXT,
			entity_name TEXT, entity_id TEXT, old_values TEXT, new_values TEXT, ip_address TEXT, user_agent TEXT, created_at DATETIME);
		INSERT INTO roles (id, name) VALUES (1, 'Super Administrator'), (2, 'Inventory Manager'), (3, 'Order Manager'), (4, 'Customer');
	`).Error)
	aSvc := auditSvc.NewAuditService(auditRepo.NewAuditRepository(db))
	return service.NewUserService(repository.NewUserRepository(db), aSvc), db
}

func staffRequest(username, email string) *dto.CreateUserRequest {
	return &dto.CreateUserRequest{
		RoleID: 3, Username: username, Email: email, Password: "OrderDesk#2026",
		FirstName: "Kasun", LastName: "Jayasinghe",
	}
}

func TestCreateStaffUser(t *testing.T) {
	svc, db := newUserTestEnv(t)
	ctx := context.Background()

	created, err := svc.CreateUser(ctx, "admin-1", staffRequest("orders.kasun", "kasun@imanya.local"), "127.0.0.1", "test")
	require.NoError(t, err)
	require.NotEmpty(t, created.ID)
	require.Equal(t, "Order Manager", created.RoleName)
	require.True(t, created.IsActive)

	// Password is stored as a bcrypt hash, never in plain text
	var stored model.User
	require.NoError(t, db.Where("id = ?", created.ID).First(&stored).Error)
	require.NotEqual(t, "OrderDesk#2026", stored.PasswordHash)
	require.NoError(t, bcrypt.CompareHashAndPassword([]byte(stored.PasswordHash), []byte("OrderDesk#2026")))

	// Email (any letter case) and username must be unique
	_, err = svc.CreateUser(ctx, "admin-1", staffRequest("someone.else", "KASUN@imanya.local"), "127.0.0.1", "test")
	require.Error(t, err, "duplicate email must be rejected")
	_, err = svc.CreateUser(ctx, "admin-1", staffRequest("orders.kasun", "other@imanya.local"), "127.0.0.1", "test")
	require.Error(t, err, "duplicate username must be rejected")

	var count int64
	db.Table("users").Count(&count)
	require.Equal(t, int64(1), count)
}

func TestUserStatusChanges(t *testing.T) {
	svc, _ := newUserTestEnv(t)
	ctx := context.Background()

	admin, err := svc.CreateUser(ctx, "seed", &dto.CreateUserRequest{
		RoleID: 1, Username: "boss", Email: "boss@imanya.local", Password: "SuperAdmin#2026", FirstName: "Head", LastName: "Admin",
	}, "127.0.0.1", "test")
	require.NoError(t, err)
	staff, err := svc.CreateUser(ctx, admin.ID, staffRequest("orders.kasun", "kasun@imanya.local"), "127.0.0.1", "test")
	require.NoError(t, err)

	require.Error(t, svc.UpdateUserStatus(ctx, admin.ID, admin.ID, false, "127.0.0.1", "test"),
		"an administrator must not be able to deactivate their own account")

	require.NoError(t, svc.UpdateUserStatus(ctx, admin.ID, staff.ID, false, "127.0.0.1", "test"))
	got, err := svc.GetUserByID(ctx, staff.ID)
	require.NoError(t, err)
	require.False(t, got.IsActive)

	require.NoError(t, svc.UpdateUserStatus(ctx, admin.ID, staff.ID, true, "127.0.0.1", "test"))
	got, err = svc.GetUserByID(ctx, staff.ID)
	require.NoError(t, err)
	require.True(t, got.IsActive)

	err = svc.UpdateUserStatus(ctx, admin.ID, "no-such-user", false, "127.0.0.1", "test")
	require.EqualError(t, err, "user not found")
}

func TestListUsersAndRoles(t *testing.T) {
	svc, _ := newUserTestEnv(t)
	ctx := context.Background()

	for i, u := range []string{"a", "b", "c"} {
		req := staffRequest("user."+u, u+"@imanya.local")
		req.RoleID = 2 + i%2
		_, err := svc.CreateUser(ctx, "admin-1", req, "127.0.0.1", "test")
		require.NoError(t, err)
	}

	users, total, err := svc.ListUsers(ctx, 1, 2)
	require.NoError(t, err)
	require.Equal(t, int64(3), total)
	require.Len(t, users, 2)
	for _, u := range users {
		require.NotEmpty(t, u.RoleName, "role name must be loaded for the staff list")
	}

	roles, err := svc.GetRoles(ctx)
	require.NoError(t, err)
	require.Len(t, roles, 4)
}

func TestChangeOwnPassword(t *testing.T) {
	svc, db := newUserTestEnv(t)
	ctx := context.Background()

	admin, err := svc.CreateUser(ctx, "seed", &dto.CreateUserRequest{
		RoleID: 1, Username: "boss", Email: "boss@imanya.local", Password: "Admin@123456", FirstName: "Head", LastName: "Admin",
	}, "127.0.0.1", "test")
	require.NoError(t, err)

	change := func(current, next, confirm string) error {
		return svc.ChangeOwnPassword(ctx, admin.ID, &dto.ChangeOwnPasswordRequest{
			CurrentPassword: current, NewPassword: next, ConfirmPassword: confirm,
		}, "127.0.0.1", "test")
	}

	require.ErrorIs(t, change("wrong-password", "Fresh#Pass2026", "Fresh#Pass2026"), service.ErrWrongCurrentPassword)
	require.Error(t, change("Admin@123456", "Fresh#Pass2026", "Different#2026"), "confirmation must match")
	require.Error(t, change("Admin@123456", "short", "short"), "too short")
	require.Error(t, change("Admin@123456", "Admin@123456", "Admin@123456"), "must differ from current")

	require.NoError(t, change("Admin@123456", "Fresh#Pass2026", "Fresh#Pass2026"))

	var stored model.User
	require.NoError(t, db.Where("id = ?", admin.ID).First(&stored).Error)
	require.NoError(t, bcrypt.CompareHashAndPassword([]byte(stored.PasswordHash), []byte("Fresh#Pass2026")))
	require.Error(t, bcrypt.CompareHashAndPassword([]byte(stored.PasswordHash), []byte("Admin@123456")))

	var audits int64
	db.Table("audit_logs").Where("action = ?", "CHANGE_OWN_PASSWORD").Count(&audits)
	require.Equal(t, int64(1), audits)

	require.Error(t, svc.ChangeOwnPassword(ctx, "no-such-user", &dto.ChangeOwnPasswordRequest{
		CurrentPassword: "x", NewPassword: "Fresh#Pass2026", ConfirmPassword: "Fresh#Pass2026",
	}, "127.0.0.1", "test"))
}
