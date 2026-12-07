package service

import (
	"context"
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"net/url"
	"strings"

	"distribution-management/internal/catalog/dto"
	"distribution-management/internal/catalog/model"
	"distribution-management/internal/platform/storage"
)

const maxProductImages = 5

// AddImageFromURL copies a public https image into image storage and attaches it to a product.
// Copying the same link to the same product again returns the existing image instead of a duplicate.
func (s *productService) AddImageFromURL(ctx context.Context, actorID, productID, sourceURL, ip, ua string) (*dto.ProductImageResponse, error) {
	remote, ok := s.storage.(storage.RemoteImageStore)
	if !ok {
		return nil, errors.New("copying images from links needs Cloudinary image storage (set CLOUDINARY_URL)")
	}
	sourceURL = strings.TrimSpace(sourceURL)
	if u, err := url.Parse(sourceURL); err != nil || u.Scheme != "https" || u.Host == "" {
		return nil, errors.New("image link must start with https://")
	}
	product, err := s.repo.GetByID(ctx, productID)
	if err != nil {
		return nil, errors.New("product not found")
	}

	sum := sha1.Sum([]byte(product.ID + "|" + sourceURL))
	key := hex.EncodeToString(sum[:])[:24]
	hasPrimary := false
	for _, img := range product.Images {
		if strings.Contains(img.ImageURL, "/link-"+key) {
			return toImageResponse(&img), nil
		}
		hasPrimary = hasPrimary || img.IsPrimary
	}
	if len(product.Images) >= maxProductImages {
		return nil, errors.New("this product already has the maximum of 5 photos")
	}

	imageURL, err := remote.SaveImageFromURL(sourceURL, key)
	if err != nil {
		return nil, err
	}
	image := &model.ProductImage{
		ProductID: product.ID,
		ImageURL:  imageURL,
		AltText:   truncateRunes(product.Name, 255),
		IsPrimary: !hasPrimary,
		SortOrder: len(product.Images),
	}
	if err := s.repo.AddImage(ctx, image); err != nil {
		return nil, err
	}
	s.auditService.LogAction(ctx, &actorID, "UPLOAD_PRODUCT_IMAGE", "product_images", image.ID, nil, image, ip, ua)
	return toImageResponse(image), nil
}

// LookupSKUs finds products by SKU (ignoring case) so photos named after SKUs can be matched.
func (s *productService) LookupSKUs(ctx context.Context, skus []string) ([]dto.SKULookupItem, error) {
	keys := make([]string, 0, len(skus))
	for _, sku := range skus {
		if k := strings.ToLower(strings.TrimSpace(sku)); k != "" {
			keys = append(keys, k)
		}
	}
	out := []dto.SKULookupItem{}
	if len(keys) == 0 {
		return out, nil
	}
	err := s.db.WithContext(ctx).Model(&model.Product{}).
		Select("products.id, products.sku, products.name, (SELECT COUNT(*) FROM product_images pi WHERE pi.product_id = products.id) AS image_count").
		Where("LOWER(products.sku) IN ?", keys).
		Scan(&out).Error
	return out, err
}

func toImageResponse(img *model.ProductImage) *dto.ProductImageResponse {
	return &dto.ProductImageResponse{ID: img.ID, ImageURL: img.ImageURL, AltText: img.AltText, IsPrimary: img.IsPrimary}
}
