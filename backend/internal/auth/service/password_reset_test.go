package service_test

import (
	"context"
	"fmt"
	"regexp"
	"strings"
	"testing"
	"time"

	auditRepo "distribution-management/internal/audit/repository"
	auditService "distribution-management/internal/audit/service"
	"distribution-management/internal/auth/dto"
	authService "distribution-management/internal/auth/service"
	"distribution-management/internal/config"
	customerRepo "distribution-management/internal/customers/repository"
	otpRepoPkg "distribution-management/internal/otp/repository"
	otpSvc "distribution-management/internal/otp/service"
	"distribution-management/internal/platform/database"
	userModel "distribution-management/internal/users/model"
	userRepo "distribution-management/internal/users/repository"

	"github.com/joho/godotenv"
	"golang.org/x/crypto/bcrypt"
)

func TestCustomerPasswordResetFlow(t *testing.T) {
	_ = godotenv.Load("../../../.env")
	cfg, err := config.LoadConfig()
	if err != nil {
		t.Skip("Skipping PostgreSQL integration test: config unavailable")
	}
	db, err := database.Connect(cfg)
	if err != nil {
		t.Skipf("Skipping PostgreSQL integration test: database unreachable (%v)", err)
	}

	ctx := context.Background()
	uRepo := userRepo.NewUserRepository(db.DB)
	mailer := &CaptureEmailSender{}
	oService := otpSvc.NewOTPService(otpRepoPkg.NewOTPRepository(db.DB), mailer, "Imanya Fancy Goods")
	aService := auditService.NewAuditService(auditRepo.NewAuditRepository(db.DB))
	svc := authService.NewAuthService(uRepo, customerRepo.NewCustomerRepository(db.DB), oService, aService, "reset-test-secret", 24, db.DB)

	suffix := fmt.Sprintf("%d", time.Now().UnixNano())
	customerEmail := fmt.Sprintf("pwreset_test_%s@gmail.com", suffix)
	staffEmail := fmt.Sprintf("pwreset_test_staff_%s@gmail.com", suffix)
	inactiveEmail := fmt.Sprintf("pwreset_test_inactive_%s@gmail.com", suffix)

	t.Cleanup(func() {
		db.Exec("DELETE FROM email_otp_verifications WHERE email LIKE 'pwreset_test_%'")
		db.Exec("DELETE FROM audit_logs WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'pwreset_test_%')")
		db.Exec("DELETE FROM users WHERE email LIKE 'pwreset_test_%'")
		_ = db.SqlDB.Close()
	})

	mkUser := func(emailAddr string, roleID int, active bool, password string) *userModel.User {
		hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.MinCost)
		if err != nil {
			t.Fatal(err)
		}
		u := &userModel.User{
			RoleID: roleID, Username: emailAddr, Email: emailAddr, PasswordHash: string(hash),
			FirstName: "Reset", LastName: "Tester", IsActive: active, EmailVerified: true,
		}
		if err := db.Create(u).Error; err != nil {
			t.Fatalf("create user %s: %v", emailAddr, err)
		}
		return u
	}
	customer := mkUser(customerEmail, 4, true, "OldPass123")
	mkUser(staffEmail, 2, true, "StaffPass123")
	mkUser(inactiveEmail, 4, false, "OldPass123")

	request := func(emailAddr string) *otpSvc.OTPChallenge {
		t.Helper()
		ch, err := svc.RequestPasswordReset(ctx, &dto.ForgotPasswordRequest{Email: emailAddr}, "127.0.0.1")
		if err != nil {
			t.Fatalf("RequestPasswordReset(%s) returned error: %v", emailAddr, err)
		}
		if ch == nil || ch.VerificationID == "" || ch.ExpiresInSeconds <= 0 {
			t.Fatalf("RequestPasswordReset(%s) returned an incomplete challenge: %+v", emailAddr, ch)
		}
		return ch
	}

	// 1. Unknown, staff and deactivated accounts get a normal-looking response and no email
	for _, addr := range []string{"pwreset_test_nobody_" + suffix + "@gmail.com", staffEmail, inactiveEmail} {
		mailer.LastTo = ""
		request(addr)
		if mailer.LastTo != "" {
			t.Fatalf("no reset email should be sent to %s", addr)
		}
	}

	// 2. Invalid email format is rejected outright
	if _, err := svc.RequestPasswordReset(ctx, &dto.ForgotPasswordRequest{Email: "not-an-email"}, "127.0.0.1"); err == nil {
		t.Fatal("expected invalid email format to be rejected")
	}

	// 3. A real customer receives a reset email (case-insensitive lookup)
	challenge := request(strings.ToUpper(customerEmail))
	if mailer.LastTo != customerEmail {
		t.Fatalf("expected reset email to %s, got %q", customerEmail, mailer.LastTo)
	}
	if !strings.Contains(mailer.LastSubject, "Password Reset") {
		t.Fatalf("unexpected subject %q", mailer.LastSubject)
	}
	code := regexp.MustCompile(`\b(\d{6})\b`).FindStringSubmatch(mailer.LastTextBody)
	if len(code) < 2 {
		t.Fatal("could not find the 6-digit code in the email")
	}
	otp := code[1]

	// 4. Asking again within the cooldown returns the same session and sends nothing new
	mailer.LastTo = ""
	again := request(customerEmail)
	if again.VerificationID != challenge.VerificationID {
		t.Fatalf("expected the active session %s during cooldown, got %s", challenge.VerificationID, again.VerificationID)
	}
	if mailer.LastTo != "" {
		t.Fatal("no second email should be sent during the cooldown")
	}

	passwordIs := func(pw string) bool {
		var u userModel.User
		if err := db.Where("id = ?", customer.ID).First(&u).Error; err != nil {
			t.Fatal(err)
		}
		return bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(pw)) == nil
	}
	reset := func(verificationID, code, pw, confirm string) error {
		_, err := svc.ResetPassword(ctx, &dto.ResetPasswordRequest{
			VerificationID: verificationID, Email: customerEmail, OTP: code, NewPassword: pw, ConfirmPassword: confirm,
		}, "127.0.0.1", "test")
		return err
	}

	// 5. Wrong code, mismatched confirmation and a made-up session are all rejected
	wrong := "000000"
	if otp == wrong {
		wrong = "111111"
	}
	if err := reset(challenge.VerificationID, wrong, "NewPass456", "NewPass456"); err == nil {
		t.Fatal("expected wrong code to be rejected")
	}
	if err := reset(challenge.VerificationID, otp, "NewPass456", "Different456"); err == nil {
		t.Fatal("expected mismatched confirmation to be rejected")
	}
	if err := reset("00000000-0000-0000-0000-000000000000", otp, "NewPass456", "NewPass456"); err == nil {
		t.Fatal("expected unknown session to be rejected")
	}
	if !passwordIs("OldPass123") {
		t.Fatal("password must not change after failed attempts")
	}

	// 6. The right code resets the password
	if err := reset(challenge.VerificationID, otp, "NewPass456", "NewPass456"); err != nil {
		t.Fatalf("expected reset to succeed: %v", err)
	}
	if !passwordIs("NewPass456") || passwordIs("OldPass123") {
		t.Fatal("password was not updated")
	}

	// 7. The code cannot be used twice
	if err := reset(challenge.VerificationID, otp, "Another789", "Another789"); err == nil {
		t.Fatal("expected a used code to be rejected")
	}

	// 8. Login works with the new password and fails with the old one
	if _, err := svc.Login(ctx, &dto.LoginRequest{Email: customerEmail, Password: "NewPass456"}, "127.0.0.1", "test"); err != nil {
		t.Fatalf("login with new password failed: %v", err)
	}
	if _, err := svc.Login(ctx, &dto.LoginRequest{Email: customerEmail, Password: "OldPass123"}, "127.0.0.1", "test"); err == nil {
		t.Fatal("login with old password should fail")
	}
}
