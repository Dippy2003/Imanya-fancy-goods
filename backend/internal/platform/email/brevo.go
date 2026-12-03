package email

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/mail"
	"strings"
	"time"
)

// BrevoMailer sends email through Brevo's HTTPS API. Use it on hosts that block outgoing SMTP
// ports (Render's free plan, for example). The sender address must be verified in Brevo.
type BrevoMailer struct {
	APIKey    string
	FromEmail string
	FromName  string
	Endpoint  string
	Client    *http.Client
}

func NewBrevoMailer(apiKey, fromEmail, fromName string) *BrevoMailer {
	return &BrevoMailer{
		APIKey:    strings.TrimSpace(apiKey),
		FromEmail: strings.TrimSpace(fromEmail),
		FromName:  strings.TrimSpace(fromName),
		Endpoint:  "https://api.brevo.com/v3/smtp/email",
		Client:    &http.Client{Timeout: 20 * time.Second},
	}
}

func (m *BrevoMailer) ValidateConfig() error {
	if m.APIKey == "" {
		return errors.New("BREVO_API_KEY is not configured")
	}
	if addr, err := mail.ParseAddress(m.FromEmail); err != nil || !strings.EqualFold(addr.Address, m.FromEmail) {
		return errors.New("SMTP_EMAIL (the sender address) is not a valid email address")
	}
	return nil
}

func (m *BrevoMailer) Send(ctx context.Context, to, subject, htmlBody, textBody string) error {
	if err := m.ValidateConfig(); err != nil {
		return fmt.Errorf("email service is not configured: %w", err)
	}
	toAddr := strings.TrimSpace(to)
	if parsed, err := mail.ParseAddress(toAddr); err != nil || !strings.EqualFold(parsed.Address, toAddr) {
		return errors.New("invalid recipient email address")
	}

	type contact struct {
		Name  string `json:"name,omitempty"`
		Email string `json:"email"`
	}
	payload, err := json.Marshal(struct {
		Sender      contact   `json:"sender"`
		To          []contact `json:"to"`
		Subject     string    `json:"subject"`
		HTMLContent string    `json:"htmlContent,omitempty"`
		TextContent string    `json:"textContent,omitempty"`
	}{
		Sender:      contact{Name: m.FromName, Email: m.FromEmail},
		To:          []contact{{Email: toAddr}},
		Subject:     sanitizeHeader(subject),
		HTMLContent: htmlBody,
		TextContent: textBody,
	})
	if err != nil {
		return fmt.Errorf("failed to build email: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, m.Endpoint, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("api-key", m.APIKey)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")

	resp, err := m.Client.Do(req)
	if err != nil {
		return fmt.Errorf("failed to reach the email service: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		var e struct {
			Message string `json:"message"`
		}
		_ = json.Unmarshal(body, &e)
		if e.Message == "" {
			e.Message = resp.Status
		}
		return fmt.Errorf("email service rejected the message: %s", e.Message)
	}
	return nil
}
