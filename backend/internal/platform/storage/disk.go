package storage

import (
	"bytes"
	"errors"
	"fmt"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/google/uuid"
)

// ImageStore saves validated uploads and returns the URL to store and show; DeleteImage
// ignores URLs it does not own, so images from another store are left alone.
type ImageStore interface {
	SaveImage(fileHeader *multipart.FileHeader) (string, error)
	DeleteImage(publicURL string) error
}

// ImageOpener reads back an image this store saved, so it can be included in a download.
// It refuses URLs the store does not own, so it never fetches an arbitrary link.
type ImageOpener interface {
	OpenImage(publicURL string) (io.ReadCloser, error)
}

// ErrNotOwnedImage is returned by OpenImage for a URL that this store did not create.
var ErrNotOwnedImage = errors.New("image is not kept in this image store")

// RemoteImageStore can copy an image from a public link. Only Cloudinary does this: it downloads
// the link on its own servers, so this server never makes requests to user-supplied URLs.
type RemoteImageStore interface {
	SaveImageFromURL(sourceURL, key string) (string, error)
}

func defaultAllowedTypes() map[string]string {
	return map[string]string{
		"image/jpeg": ".jpg",
		"image/png":  ".png",
		"image/webp": ".webp",
	}
}

type DiskStorage struct {
	UploadDir    string
	MaxSizeBytes int64
	AllowedTypes map[string]string // Content-Type -> Extension
}

func NewDiskStorage(uploadDir string, maxSizeMB int64) (*DiskStorage, error) {
	if err := os.MkdirAll(uploadDir, 0755); err != nil {
		return nil, fmt.Errorf("failed to create upload directory %s: %w", uploadDir, err)
	}

	return &DiskStorage{
		UploadDir:    uploadDir,
		MaxSizeBytes: maxSizeMB * 1024 * 1024,
		AllowedTypes: defaultAllowedTypes(),
	}, nil
}

func (s *DiskStorage) SaveImage(fileHeader *multipart.FileHeader) (string, error) {
	src, ext, err := openValidatedImage(fileHeader, s.MaxSizeBytes, s.AllowedTypes)
	if err != nil {
		return "", err
	}
	defer src.Close()

	filename := fmt.Sprintf("%s%s", uuid.New().String(), ext)
	targetPath := filepath.Join(s.UploadDir, filename)

	dst, err := os.Create(targetPath)
	if err != nil {
		return "", fmt.Errorf("failed to create destination file: %w", err)
	}
	defer dst.Close()

	if _, err := io.Copy(dst, src); err != nil {
		return "", fmt.Errorf("failed to save file contents: %w", err)
	}

	return fmt.Sprintf("/uploads/%s", strings.ReplaceAll(filename, "\\", "/")), nil
}

// localPath resolves a public /uploads/... URL to the file inside UploadDir. It returns "" for
// URLs this store does not own and blocks paths that would leave UploadDir.
func (s *DiskStorage) localPath(publicURL string) (string, error) {
	trimmed := strings.TrimSpace(publicURL)
	if trimmed == "" || !strings.HasPrefix(trimmed, "/uploads/") {
		return "", nil
	}
	rel := strings.TrimPrefix(trimmed, "/uploads/")
	if rel == "" || strings.Contains(rel, "..") || strings.ContainsAny(rel, "/\\") {
		return "", errors.New("invalid upload path")
	}

	absDir, err := filepath.Abs(s.UploadDir)
	if err != nil {
		return "", err
	}
	target := filepath.Join(absDir, rel)
	if !strings.HasPrefix(target, absDir+string(os.PathSeparator)) {
		return "", errors.New("path traversal blocked")
	}
	return target, nil
}

// DeleteImage safely deletes a previously uploaded image given its public /uploads/... URL.
// Prevents path traversal by ensuring the resolved target stays strictly inside UploadDir.
func (s *DiskStorage) DeleteImage(publicURL string) error {
	target, err := s.localPath(publicURL)
	if err != nil || target == "" {
		return err
	}
	if err := os.Remove(target); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}

// OpenImage opens a previously uploaded image given its public /uploads/... URL.
func (s *DiskStorage) OpenImage(publicURL string) (io.ReadCloser, error) {
	target, err := s.localPath(publicURL)
	if err != nil {
		return nil, err
	}
	if target == "" {
		return nil, ErrNotOwnedImage
	}
	return os.Open(target)
}

// openValidatedImage checks the size, sniffs the real content type and decodes the image header,
// then returns the file rewound to the start with the extension for its type.
func openValidatedImage(fileHeader *multipart.FileHeader, maxSizeBytes int64, allowedTypes map[string]string) (multipart.File, string, error) {
	if fileHeader.Size > maxSizeBytes {
		return nil, "", fmt.Errorf("file size exceeds maximum allowed size of %d MB", maxSizeBytes/(1024*1024))
	}

	src, err := fileHeader.Open()
	if err != nil {
		return nil, "", fmt.Errorf("failed to open uploaded file: %w", err)
	}
	fail := func(e error) (multipart.File, string, error) {
		src.Close()
		return nil, "", e
	}

	// Sniff first 512 bytes for genuine MIME type
	buffer := make([]byte, 512)
	n, err := src.Read(buffer)
	if err != nil && err != io.EOF {
		return fail(fmt.Errorf("failed to inspect file header: %w", err))
	}

	contentType := http.DetectContentType(buffer[:n])
	ext, allowed := allowedTypes[contentType]
	if !allowed {
		return fail(errors.New("unsupported file format. Allowed formats: JPEG, PNG, WEBP"))
	}

	// Verify actual image content (not just magic bytes/extension)
	if _, err := src.Seek(0, io.SeekStart); err != nil {
		return fail(fmt.Errorf("failed to reset file pointer: %w", err))
	}
	if err := validateDecodedImage(src, contentType); err != nil {
		return fail(err)
	}
	if _, err := src.Seek(0, io.SeekStart); err != nil {
		return fail(fmt.Errorf("failed to reset file pointer: %w", err))
	}
	return src, ext, nil
}

func validateDecodedImage(r io.Reader, contentType string) error {
	switch contentType {
	case "image/jpeg", "image/png":
		cfg, format, err := image.DecodeConfig(r)
		if err != nil || cfg.Width <= 0 || cfg.Height <= 0 {
			return errors.New("invalid or corrupted image file")
		}
		if (contentType == "image/jpeg" && format != "jpeg") || (contentType == "image/png" && format != "png") {
			return errors.New("image content does not match declared format")
		}
		return nil
	case "image/webp":
		header := make([]byte, 16)
		n, err := io.ReadFull(r, header)
		if err != nil || n < 16 {
			return errors.New("invalid or corrupted WebP image")
		}
		// RIFF <4-byte size> WEBP VP8?/VP8L/VP8X
		if !bytes.Equal(header[0:4], []byte("RIFF")) || !bytes.Equal(header[8:12], []byte("WEBP")) {
			return errors.New("invalid or corrupted WebP image")
		}
		chunk := string(header[12:16])
		if chunk != "VP8 " && chunk != "VP8L" && chunk != "VP8X" {
			return errors.New("unsupported or corrupted WebP bitstream")
		}
		return nil
	default:
		return errors.New("unsupported image format")
	}
}
