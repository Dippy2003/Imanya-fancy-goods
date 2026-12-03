package email

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestBrevoMailerSend(t *testing.T) {
	var got map[string]any
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("api-key") != "test-key" {
			t.Errorf("missing api key header")
		}
		body, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(body, &got)
		w.WriteHeader(http.StatusCreated)
		_, _ = io.WriteString(w, `{"messageId":"<x@brevo>"}`)
	}))
	defer srv.Close()

	m := NewBrevoMailer("test-key", "shop@example.lk", "Imanya Fancy Goods")
	m.Endpoint = srv.URL
	if err := m.Send(context.Background(), "buyer@example.lk", "Your code", "<b>123456</b>", "123456"); err != nil {
		t.Fatalf("Send failed: %v", err)
	}
	sender := got["sender"].(map[string]any)
	to := got["to"].([]any)[0].(map[string]any)
	if sender["email"] != "shop@example.lk" || sender["name"] != "Imanya Fancy Goods" || to["email"] != "buyer@example.lk" {
		t.Fatalf("unexpected payload: %v", got)
	}
	if got["subject"] != "Your code" || got["htmlContent"] != "<b>123456</b>" || got["textContent"] != "123456" {
		t.Fatalf("unexpected content: %v", got)
	}
}

func TestBrevoMailerErrors(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
		_, _ = io.WriteString(w, `{"code":"invalid_parameter","message":"sender is not valid"}`)
	}))
	defer srv.Close()

	m := NewBrevoMailer("test-key", "shop@example.lk", "Shop")
	m.Endpoint = srv.URL
	err := m.Send(context.Background(), "buyer@example.lk", "s", "h", "t")
	if err == nil || !strings.Contains(err.Error(), "sender is not valid") {
		t.Fatalf("expected Brevo's message in the error, got %v", err)
	}
	if err := m.Send(context.Background(), "not-an-email", "s", "h", "t"); err == nil {
		t.Fatal("expected invalid recipient to be rejected")
	}
	if NewBrevoMailer("", "shop@example.lk", "Shop").ValidateConfig() == nil {
		t.Fatal("missing API key must be reported")
	}
}
