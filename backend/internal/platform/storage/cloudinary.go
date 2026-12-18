package storage

import (
	"bytes"
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
)

// CloudinaryStorage keeps uploaded images on Cloudinary, so they survive redeploys on hosts
// whose disk is wiped (Render's free plan, for example). Uploads are validated exactly like
// DiskStorage before they leave the server.
type CloudinaryStorage struct {
	CloudName    string
	APIKey       string
	APISecret    string
	Folder       string
	MaxSizeBytes int64
	AllowedTypes map[string]string

	// APIBase and DeliveryBase are overridable for tests.
	APIBase      string
	DeliveryBase string
	Client       *http.Client
	now          func() time.Time
}

// NewCloudinaryStorage reads a CLOUDINARY_URL of the form cloudinary://<api_key>:<api_secret>@<cloud_name>.
func NewCloudinaryStorage(cloudinaryURL, folder string, maxSizeMB int64) (*CloudinaryStorage, error) {
	u, err := url.Parse(strings.TrimSpace(cloudinaryURL))
	if err != nil || u.Scheme != "cloudinary" || u.User == nil || u.Host == "" {
		return nil, errors.New("CLOUDINARY_URL must look like cloudinary://<api_key>:<api_secret>@<cloud_name>")
	}
	secret, _ := u.User.Password()
	if u.User.Username() == "" || secret == "" {
		return nil, errors.New("CLOUDINARY_URL is missing the API key or secret")
	}
	folder = strings.Trim(strings.TrimSpace(folder), "/")
	if folder == "" {
		folder = "imanya"
	}
	return &CloudinaryStorage{
		CloudName:    u.Host,
		APIKey:       u.User.Username(),
		APISecret:    secret,
		Folder:       folder,
		MaxSizeBytes: maxSizeMB * 1024 * 1024,
		AllowedTypes: defaultAllowedTypes(),
		APIBase:      "https://api.cloudinary.com/v1_1/" + u.Host,
		DeliveryBase: "https://res.cloudinary.com/" + u.Host + "/image/upload/",
		Client:       &http.Client{Timeout: 60 * time.Second},
		now:          time.Now,
	}, nil
}

// sign implements Cloudinary's request signature: the parameters sorted by name, joined as
// key=value with &, followed by the API secret, hashed with SHA-1.
func (s *CloudinaryStorage) sign(params map[string]string) string {
	keys := make([]string, 0, len(params))
	for k := range params {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	parts := make([]string, 0, len(keys))
	for _, k := range keys {
		parts = append(parts, k+"="+params[k])
	}
	sum := sha1.Sum([]byte(strings.Join(parts, "&") + s.APISecret))
	return hex.EncodeToString(sum[:])
}

func (s *CloudinaryStorage) SaveImage(fileHeader *multipart.FileHeader) (string, error) {
	src, ext, err := openValidatedImage(fileHeader, s.MaxSizeBytes, s.AllowedTypes)
	if err != nil {
		return "", err
	}
	defer src.Close()

	params := map[string]string{
		"public_id": s.Folder + "/" + uuid.New().String(),
		"timestamp": strconv.FormatInt(s.now().Unix(), 10),
	}
	return s.upload(params, func(w *multipart.Writer) error {
		part, err := w.CreateFormFile("file", "upload"+ext)
		if err != nil {
			return err
		}
		_, err = io.Copy(part, src)
		return err
	})
}

var remoteKey = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)

// SaveImageFromURL asks Cloudinary to download a public https image itself, so this server never
// fetches user-supplied URLs. key makes the stored name stable: the same key overwrites, never duplicates.
func (s *CloudinaryStorage) SaveImageFromURL(sourceURL, key string) (string, error) {
	u, err := url.Parse(sourceURL)
	if err != nil || u.Scheme != "https" || u.Host == "" {
		return "", errors.New("image link must start with https://")
	}
	if !remoteKey.MatchString(key) {
		return "", errors.New("invalid image key")
	}
	params := map[string]string{
		"public_id":       s.Folder + "/link-" + key,
		"timestamp":       strconv.FormatInt(s.now().Unix(), 10),
		"allowed_formats": "jpg,jpeg,png,webp",
	}
	return s.upload(params, func(w *multipart.Writer) error {
		return w.WriteField("file", sourceURL)
	})
}

// upload sends a signed upload request; writeFile adds the "file" field (bytes or a URL).
func (s *CloudinaryStorage) upload(params map[string]string, writeFile func(*multipart.Writer) error) (string, error) {
	var body bytes.Buffer
	w := multipart.NewWriter(&body)
	for k, v := range params {
		_ = w.WriteField(k, v)
	}
	_ = w.WriteField("api_key", s.APIKey)
	_ = w.WriteField("signature", s.sign(params))
	if err := writeFile(w); err != nil {
		return "", fmt.Errorf("failed to prepare upload: %w", err)
	}
	if err := w.Close(); err != nil {
		return "", fmt.Errorf("failed to prepare upload: %w", err)
	}

	req, err := http.NewRequest(http.MethodPost, s.APIBase+"/image/upload", &body)
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", w.FormDataContentType())

	var out struct {
		SecureURL string `json:"secure_url"`
	}
	if err := s.do(req, &out); err != nil {
		return "", err
	}
	if out.SecureURL == "" {
		return "", errors.New("image upload failed: no URL returned")
	}
	return out.SecureURL, nil
}

var versionSegment = regexp.MustCompile(`^v\d+/`)

// publicID returns the Cloudinary public ID for a URL this store created, or "" for any other URL.
func (s *CloudinaryStorage) publicID(publicURL string) string {
	rest, ok := strings.CutPrefix(strings.TrimSpace(publicURL), s.DeliveryBase)
	if !ok {
		return ""
	}
	rest = versionSegment.ReplaceAllString(rest, "")
	if i := strings.LastIndex(rest, "."); i > 0 {
		rest = rest[:i]
	}
	if !strings.HasPrefix(rest, s.Folder+"/") || strings.Contains(rest, "..") {
		return ""
	}
	return rest
}

// DeleteImage removes an image this store uploaded; other URLs (old /uploads/ paths) are ignored.
func (s *CloudinaryStorage) DeleteImage(publicURL string) error {
	id := s.publicID(publicURL)
	if id == "" {
		return nil
	}
	params := map[string]string{
		"public_id": id,
		"timestamp": strconv.FormatInt(s.now().Unix(), 10),
	}
	form := url.Values{}
	for k, v := range params {
		form.Set(k, v)
	}
	form.Set("api_key", s.APIKey)
	form.Set("signature", s.sign(params))

	req, err := http.NewRequest(http.MethodPost, s.APIBase+"/image/destroy", strings.NewReader(form.Encode()))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	var out struct {
		Result string `json:"result"`
		Error  *struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	return s.do(req, &out)
}

// maxDownloadBytes caps one image read back for a download.
const maxDownloadBytes = 50 << 20

// OpenImage downloads an image this store uploaded. Other URLs are refused, so the server
// only ever requests its own Cloudinary delivery links.
func (s *CloudinaryStorage) OpenImage(publicURL string) (io.ReadCloser, error) {
	if s.publicID(publicURL) == "" {
		return nil, ErrNotOwnedImage
	}
	resp, err := s.Client.Get(strings.TrimSpace(publicURL))
	if err != nil {
		return nil, fmt.Errorf("image service unreachable: %w", err)
	}
	if resp.StatusCode != http.StatusOK {
		resp.Body.Close()
		return nil, fmt.Errorf("image service error: %s", resp.Status)
	}
	return struct {
		io.Reader
		io.Closer
	}{io.LimitReader(resp.Body, maxDownloadBytes), resp.Body}, nil
}

func (s *CloudinaryStorage) do(req *http.Request, out any) error {
	resp, err := s.Client.Do(req)
	if err != nil {
		return fmt.Errorf("image service unreachable: %w", err)
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode >= 300 {
		var e struct {
			Error struct {
				Message string `json:"message"`
			} `json:"error"`
		}
		_ = json.Unmarshal(data, &e)
		if e.Error.Message == "" {
			e.Error.Message = resp.Status
		}
		return fmt.Errorf("image service error: %s", e.Error.Message)
	}
	if err := json.Unmarshal(data, out); err != nil {
		return fmt.Errorf("image service returned an unexpected response: %w", err)
	}
	return nil
}
