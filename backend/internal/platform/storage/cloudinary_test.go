package storage

import (
	"crypto/sha1"
	"encoding/hex"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestNewCloudinaryStorageParsesURL(t *testing.T) {
	s, err := NewCloudinaryStorage("cloudinary://key123:sec456@democloud", "", 5)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if s.CloudName != "democloud" || s.APIKey != "key123" || s.APISecret != "sec456" || s.Folder != "imanya" {
		t.Fatalf("parsed wrong values: %+v", s)
	}
	for _, bad := range []string{"", "https://x", "cloudinary://democloud", "cloudinary://key@democloud"} {
		if _, err := NewCloudinaryStorage(bad, "", 5); err == nil {
			t.Fatalf("expected %q to be rejected", bad)
		}
	}
}

func newTestCloudinary(t *testing.T, handler http.HandlerFunc) *CloudinaryStorage {
	t.Helper()
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	s, err := NewCloudinaryStorage("cloudinary://key123:sec456@democloud", "shop", 5)
	if err != nil {
		t.Fatal(err)
	}
	s.APIBase = srv.URL
	s.Client = srv.Client()
	s.now = func() time.Time { return time.Unix(1700000000, 0) }
	return s
}

func expectedSignature(toSign string) string {
	sum := sha1.Sum([]byte(toSign + "sec456"))
	return hex.EncodeToString(sum[:])
}

func TestCloudinarySaveImage(t *testing.T) {
	var gotPublicID string
	s := newTestCloudinary(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/image/upload" {
			t.Errorf("unexpected path %s", r.URL.Path)
		}
		if err := r.ParseMultipartForm(10 << 20); err != nil {
			t.Fatal(err)
		}
		gotPublicID = r.FormValue("public_id")
		want := expectedSignature("public_id=" + gotPublicID + "&timestamp=1700000000")
		if r.FormValue("signature") != want || r.FormValue("api_key") != "key123" {
			t.Errorf("bad signature or key")
		}
		f, _, err := r.FormFile("file")
		if err != nil {
			t.Fatal(err)
		}
		data, _ := io.ReadAll(f)
		if len(data) == 0 {
			t.Error("file body is empty")
		}
		_, _ = io.WriteString(w, `{"secure_url":"https://res.cloudinary.com/democloud/image/upload/v1/`+gotPublicID+`.png"}`)
	})

	url, err := s.SaveImage(buildMultipartFileHeader(t, "a.png", "image/png", makeValidPNG(t)))
	if err != nil {
		t.Fatalf("SaveImage failed: %v", err)
	}
	if !strings.HasPrefix(gotPublicID, "shop/") {
		t.Fatalf("public id should be in the folder, got %q", gotPublicID)
	}
	if !strings.HasPrefix(url, "https://res.cloudinary.com/democloud/image/upload/") {
		t.Fatalf("unexpected url %s", url)
	}

	// Invalid files never reach Cloudinary
	if _, err := s.SaveImage(buildMultipartFileHeader(t, "evil.jpg", "image/jpeg", []byte("#!/bin/sh"))); err == nil {
		t.Fatal("expected spoofed file to be rejected")
	}
}

func TestCloudinaryUploadErrorIsReported(t *testing.T) {
	s := newTestCloudinary(t, func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = io.WriteString(w, `{"error":{"message":"Invalid Signature"}}`)
	})
	_, err := s.SaveImage(buildMultipartFileHeader(t, "a.png", "image/png", makeValidPNG(t)))
	if err == nil || !strings.Contains(err.Error(), "Invalid Signature") {
		t.Fatalf("expected Cloudinary error message, got %v", err)
	}
}

func TestCloudinaryDeleteImage(t *testing.T) {
	calls := 0
	s := newTestCloudinary(t, func(w http.ResponseWriter, r *http.Request) {
		calls++
		_ = r.ParseForm()
		if r.URL.Path != "/image/destroy" || r.FormValue("public_id") != "shop/abc" {
			t.Errorf("unexpected destroy call %s %q", r.URL.Path, r.FormValue("public_id"))
		}
		if r.FormValue("signature") != expectedSignature("public_id=shop/abc&timestamp=1700000000") {
			t.Error("bad signature")
		}
		_, _ = io.WriteString(w, `{"result":"ok"}`)
	})

	if err := s.DeleteImage("https://res.cloudinary.com/democloud/image/upload/v1712/shop/abc.jpg"); err != nil {
		t.Fatal(err)
	}
	// URLs this store does not own are ignored
	for _, other := range []string{
		"/uploads/old.png",
		"https://res.cloudinary.com/othercloud/image/upload/v1/shop/abc.jpg",
		"https://res.cloudinary.com/democloud/image/upload/v1/elsewhere/abc.jpg",
		"",
	} {
		if err := s.DeleteImage(other); err != nil {
			t.Fatal(err)
		}
	}
	if calls != 1 {
		t.Fatalf("expected exactly one destroy call, got %d", calls)
	}
}

func TestCloudinarySaveImageFromURL(t *testing.T) {
	s := newTestCloudinary(t, func(w http.ResponseWriter, r *http.Request) {
		if err := r.ParseMultipartForm(1 << 20); err != nil {
			t.Fatal(err)
		}
		if r.FormValue("file") != "https://example.com/a.jpg" || r.FormValue("public_id") != "shop/link-abc123" {
			t.Errorf("unexpected upload %q %q", r.FormValue("file"), r.FormValue("public_id"))
		}
		want := expectedSignature("allowed_formats=jpg,jpeg,png,webp&public_id=shop/link-abc123&timestamp=1700000000")
		if r.FormValue("signature") != want {
			t.Error("bad signature")
		}
		_, _ = io.WriteString(w, `{"secure_url":"https://res.cloudinary.com/democloud/image/upload/v1/shop/link-abc123.jpg"}`)
	})

	got, err := s.SaveImageFromURL("https://example.com/a.jpg", "abc123")
	if err != nil || !strings.HasSuffix(got, "/shop/link-abc123.jpg") {
		t.Fatalf("unexpected result %q %v", got, err)
	}
	for _, bad := range []string{"http://example.com/a.jpg", "file:///etc/passwd", "ftp://x/y", "not a url"} {
		if _, err := s.SaveImageFromURL(bad, "abc123"); err == nil {
			t.Errorf("%q should be rejected", bad)
		}
	}
	if _, err := s.SaveImageFromURL("https://example.com/a.jpg", "../evil"); err == nil {
		t.Error("unsafe key should be rejected")
	}
}
