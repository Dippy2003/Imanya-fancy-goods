import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Product } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import { publicApi } from '../../../services/endpoints';
import { Modal } from '../../../components/ui/Modal';
import { Package, ExternalLink } from 'lucide-react';
import { ProductDetails } from './ProductDetails';

interface ProductQuickViewModalProps {
  product: Product | null;
  isOpen: boolean;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => Promise<void>;
  relatedProducts?: Product[];
  onSelectProduct?: (product: Product) => void;
}

export const ProductQuickViewModal: React.FC<ProductQuickViewModalProps> = ({
  product,
  isOpen,
  onClose,
  onAddToCart,
  relatedProducts = [],
  onSelectProduct,
}) => {
  const [liveProduct, setLiveProduct] = useState<Product | null>(product);

  useEffect(() => {
    setLiveProduct(product);
  }, [product]);

  // Always refresh single product details from backend on modal open so discounts & stock are real-time
  useEffect(() => {
    if (!isOpen || !product?.id) return;
    let cancelled = false;
    publicApi
      .getProduct(product.id)
      .then((res) => {
        if (!cancelled && res.success && res.data) {
          setLiveProduct(res.data);
        }
      })
      .catch(() => {
        // Keep passed product snapshot on transient fetch errors
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, product?.id]);

  const activeProduct = liveProduct || product;
  if (!activeProduct) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`SKU: ${activeProduct.sku} — ${activeProduct.name}`}
      maxWidth="3xl"
    >
      <div className="space-y-6 p-1">
        <ProductDetails
          product={activeProduct}
          onAddToCart={onAddToCart}
          onAdded={onClose}
          headingLevel="h3"
          titleExtra={
            activeProduct.slug ? (
              <Link
                to={`/products/${activeProduct.slug}`}
                onClick={onClose}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2C6291] hover:text-[#235077] hover:underline"
              >
                View full product page
                <ExternalLink className="h-3 w-3" />
              </Link>
            ) : null
          }
        />

        {/* Related Products Strip (Same category, consistent live discount pricing) */}
        {relatedProducts.length > 0 && (
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <h5 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Related Products in {activeProduct.category_name}
            </h5>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {relatedProducts.slice(0, 4).map((rel) => {
                const relDiscounted = Boolean(rel.is_discount_active);
                const relPrice =
                  relDiscounted && rel.discounted_price !== undefined && rel.discounted_price > 0
                    ? rel.discounted_price
                    : rel.selling_price;
                return (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => onSelectProduct?.(rel)}
                    className="text-left p-2.5 rounded-xl border border-slate-200 hover:border-[#2C6291] bg-white transition-all space-y-1.5 group"
                  >
                    <div className="relative h-20 rounded-lg bg-slate-50 flex items-center justify-center overflow-hidden">
                      {relDiscounted && Number(rel.discount_percent || 0) > 0 && (
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black">
                          {rel.discount_percent}% OFF
                        </span>
                      )}
                      {rel.images?.[0]?.image_url ? (
                        <img
                          src={rel.images[0].image_url}
                          alt={rel.name}
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <Package className="h-6 w-6 text-slate-300" />
                      )}
                    </div>
                    <p className="text-[11px] font-bold text-slate-800 group-hover:text-[#2C6291] line-clamp-1">
                      {rel.name}
                    </p>
                    <div className="flex items-baseline gap-1.5">
                      <span
                        className={`text-xs font-black ${
                          relDiscounted ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {formatCurrency(relPrice)}
                      </span>
                      {relDiscounted && (
                        <span className="text-[10px] text-slate-400 line-through">
                          {formatCurrency(rel.selling_price)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
