package service

import (
	"context"
	"errors"
	"net/mail"
	"strings"

	"distribution-management/internal/auth/dto"
	otpSvc "distribution-management/internal/otp/service"
	"distribution-management/internal/platform/email"
	userModel "distribution-management/internal/users/model"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

const customerRoleName = "Customer"

// errResetInvalid is returned for every reset failure that could otherwise reveal
// whether an account exists (unknown email, deactivated account, staff account).
var errResetInvalid = errors.New("invalid or expired verification code. Please request a new code")

// RequestPasswordReset emails a 6-digit reset code to an active, verified customer account.
//
// The response looks the same whether or not the email belongs to an account (including
// during the resend cooldown), so this endpoint cannot be used to find out which email
// addresses are registered. Staff accounts are not eligible; administrators reset those.
func (s *authService) RequestPasswordReset(ctx context.Context, req *dto.ForgotPasswordRequest, ip string) (*otpSvc.OTPChallenge, error) {
	if s.otpService == nil {
		return nil, errors.New("email verification service is unavailable")
	}

	emailAddr := strings.ToLower(strings.TrimSpace(req.Email))
	if _, err := mail.ParseAddress(emailAddr); err != nil || !strings.Contains(emailAddr, ".") {
		return nil, errors.New("please provide a valid email address")
	}

	decoy := &otpSvc.OTPChallenge{
		VerificationID:        uuid.NewString(),
		Email:                 emailAddr,
		ExpiresInSeconds:      int(otpSvc.OTPExpiryDuration.Seconds()),
		ResendCooldownSeconds: int(otpSvc.ResendCooldown.Seconds()),
	}

	user, err := s.userRepo.GetByEmail(ctx, emailAddr)
	if err != nil || user == nil || !user.IsActive || !user.EmailVerified || user.Role.Name != customerRoleName {
		return decoy, nil
	}

	challenge, err := s.otpService.IssueOTP(ctx, otpSvc.IssueOTPParams{
		Purpose:       email.PurposeResetPassword,
		Email:         emailAddr,
		RecipientName: strings.TrimSpace(user.FirstName),
		UserID:        &user.ID,
		RequestIP:     ip,
	})
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "please wait") {
			// A code was sent less than a minute ago: hand back that session so the code
			// already in the customer's inbox keeps working, without revealing the cooldown.
			if active, activeErr := s.otpService.ActiveChallenge(ctx, emailAddr, email.PurposeResetPassword); activeErr == nil {
				active.ResendCooldownSeconds = int(otpSvc.ResendCooldown.Seconds())
				return active, nil
			}
			return decoy, nil
		}
		// Email delivery failures are reported (503) so the customer knows to try again later.
		return nil, err
	}
	return challenge, nil
}

// ResetPassword verifies the emailed code and sets the customer's new password.
func (s *authService) ResetPassword(ctx context.Context, req *dto.ResetPasswordRequest, ip, ua string) (*dto.PasswordResetResponse, error) {
	if s.otpService == nil || s.db == nil {
		return nil, errors.New("email verification service is unavailable")
	}

	emailAddr := strings.ToLower(strings.TrimSpace(req.Email))
	if len(req.NewPassword) < 6 {
		return nil, errors.New("password must be at least 6 characters long")
	}
	if len(req.NewPassword) > 72 {
		// bcrypt only uses the first 72 bytes
		return nil, errors.New("password must be at most 72 characters long")
	}
	if req.ConfirmPassword != "" && req.NewPassword != req.ConfirmPassword {
		return nil, errors.New("password and confirm password do not match")
	}

	newHash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		return nil, errors.New("failed to secure the new password")
	}

	var userID string
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		rec, err := s.otpService.VerifyAndConsume(ctx, tx, req.VerificationID, emailAddr, email.PurposeResetPassword, req.OTP)
		if err != nil {
			if strings.Contains(strings.ToLower(err.Error()), "not found") {
				return errResetInvalid
			}
			return err
		}
		if rec.UserID == nil {
			return errResetInvalid
		}

		var user userModel.User
		if err := tx.Preload("Role").Where("id = ?", *rec.UserID).First(&user).Error; err != nil {
			return errResetInvalid
		}
		if !user.IsActive || user.Role.Name != customerRoleName || !strings.EqualFold(user.Email, emailAddr) {
			return errResetInvalid
		}

		if err := tx.Model(&userModel.User{}).Where("id = ?", user.ID).Update("password_hash", string(newHash)).Error; err != nil {
			return errors.New("failed to update password. Please try again")
		}
		userID = user.ID
		return nil
	})
	if err != nil {
		return nil, err
	}

	s.auditService.LogAction(ctx, &userID, "PASSWORD_RESET", "users", userID, nil, map[string]string{"email": emailAddr, "method": "email_otp"}, ip, ua)

	return &dto.PasswordResetResponse{
		Message: "Your password has been reset. You can now sign in with your new password.",
		Email:   emailAddr,
	}, nil
}
