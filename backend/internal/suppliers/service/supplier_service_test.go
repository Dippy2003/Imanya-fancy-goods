package service_test

import (
	"context"
	"testing"

	auditRepo "distribution-management/internal/audit/repository"
	auditSvc "distribution-management/internal/audit/service"
	"distribution-management/internal/suppliers/dto"
	"distribution-management/internal/suppliers/repository"
	"distribution-management/internal/suppliers/service"

	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func newSupplierTestEnv(t *testing.T) (service.SupplierService, *gorm.DB) {
	t.Helper()
	db, err := gorm.Open(sqlite.Open("file:"+t.Name()+"?mode=memory&cache=shared"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.Exec(`
		CREATE TABLE suppliers (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), name TEXT UNIQUE NOT NULL,
			contact_person TEXT, email TEXT, phone TEXT, address TEXT, is_active BOOLEAN NOT NULL DEFAULT TRUE,
			created_at DATETIME, updated_at DATETIME);
		CREATE TABLE purchase_orders (id TEXT PRIMARY KEY, supplier_id TEXT);
		CREATE TABLE audit_logs (id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))), user_id TEXT, action TEXT,
			entity_name TEXT, entity_id TEXT, old_values TEXT, new_values TEXT, ip_address TEXT, user_agent TEXT, created_at DATETIME);
	`).Error)
	aSvc := auditSvc.NewAuditService(auditRepo.NewAuditRepository(db))
	return service.NewSupplierService(repository.NewSupplierRepository(db), aSvc), db
}

func boolPtr(b bool) *bool { return &b }

func TestSupplierCreateAndUpdate(t *testing.T) {
	svc, _ := newSupplierTestEnv(t)
	ctx := context.Background()

	created, err := svc.Create(ctx, "admin-1", &dto.SupplierRequest{
		Name: "Guangzhou Gifts Co", ContactPerson: "Li Wei", Email: "sales@gzgifts.example", Phone: "+86 20 5555 0101",
	}, "127.0.0.1", "test")
	require.NoError(t, err)
	require.NotEmpty(t, created.ID)
	require.True(t, created.IsActive, "suppliers are active by default")

	_, err = svc.Create(ctx, "admin-1", &dto.SupplierRequest{Name: "Guangzhou Gifts Co"}, "127.0.0.1", "test")
	require.Error(t, err, "duplicate supplier names must be rejected")

	inactive, err := svc.Create(ctx, "admin-1", &dto.SupplierRequest{Name: "Old Supplier", IsActive: boolPtr(false)}, "127.0.0.1", "test")
	require.NoError(t, err)
	stored, err := svc.GetByID(ctx, inactive.ID)
	require.NoError(t, err)
	require.False(t, stored.IsActive, "a supplier created as inactive must be stored as inactive")

	// Update without is_active keeps the current status
	updated, err := svc.Update(ctx, "admin-1", created.ID, &dto.SupplierRequest{
		Name: "Guangzhou Gifts Co Ltd", ContactPerson: "Chen Jing", Phone: "+86 20 5555 0199",
	}, "127.0.0.1", "test")
	require.NoError(t, err)
	require.Equal(t, "Guangzhou Gifts Co Ltd", updated.Name)
	require.Equal(t, "Chen Jing", updated.ContactPerson)
	require.True(t, updated.IsActive)

	deactivated, err := svc.Update(ctx, "admin-1", created.ID, &dto.SupplierRequest{
		Name: "Guangzhou Gifts Co Ltd", IsActive: boolPtr(false),
	}, "127.0.0.1", "test")
	require.NoError(t, err)
	require.False(t, deactivated.IsActive)

	_, err = svc.Update(ctx, "admin-1", "no-such-id", &dto.SupplierRequest{Name: "X"}, "127.0.0.1", "test")
	require.Error(t, err)
}

func TestSupplierDeleteRules(t *testing.T) {
	svc, db := newSupplierTestEnv(t)
	ctx := context.Background()

	withPO, err := svc.Create(ctx, "admin-1", &dto.SupplierRequest{Name: "Has Orders"}, "127.0.0.1", "test")
	require.NoError(t, err)
	require.NoError(t, db.Exec("INSERT INTO purchase_orders (id, supplier_id) VALUES ('po-1', ?)", withPO.ID).Error)

	err = svc.Delete(ctx, "admin-1", withPO.ID, "127.0.0.1", "test")
	require.Error(t, err, "suppliers with purchase orders must not be deleted")
	_, err = svc.GetByID(ctx, withPO.ID)
	require.NoError(t, err, "supplier must still exist")

	unused, err := svc.Create(ctx, "admin-1", &dto.SupplierRequest{Name: "No Orders"}, "127.0.0.1", "test")
	require.NoError(t, err)
	require.NoError(t, svc.Delete(ctx, "admin-1", unused.ID, "127.0.0.1", "test"))
	_, err = svc.GetByID(ctx, unused.ID)
	require.Error(t, err)

	require.Error(t, svc.Delete(ctx, "admin-1", "no-such-id", "127.0.0.1", "test"))
}

func TestSupplierList(t *testing.T) {
	svc, _ := newSupplierTestEnv(t)
	ctx := context.Background()

	for _, s := range []struct {
		name   string
		active bool
	}{{"Zeta Imports", true}, {"Alpha Traders", true}, {"Mid Wholesale", false}} {
		_, err := svc.Create(ctx, "admin-1", &dto.SupplierRequest{Name: s.name, IsActive: boolPtr(s.active)}, "127.0.0.1", "test")
		require.NoError(t, err)
	}

	all, total, err := svc.List(ctx, false, 1, 20)
	require.NoError(t, err)
	require.Equal(t, int64(3), total)
	require.Equal(t, "Alpha Traders", all[0].Name, "suppliers are listed alphabetically")

	active, total, err := svc.List(ctx, true, 1, 20)
	require.NoError(t, err)
	require.Equal(t, int64(2), total)
	for _, s := range active {
		require.True(t, s.IsActive)
	}

	page2, total, err := svc.List(ctx, false, 2, 2)
	require.NoError(t, err)
	require.Equal(t, int64(3), total)
	require.Len(t, page2, 1)
}
