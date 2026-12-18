import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, PackageX } from 'lucide-react';
import { publicApi } from '../../services/endpoints';
import { Product } from '../../types';
import { useCart } from '../cart/CartContext';
import { Spinner } from '../../components/ui/Spinner';
import { ProductDetails } from '../customer/components/ProductDetails';
import { ProductCard, ProductGrid } from '../customer/components/ProductCard';
import { Seo } from '../../seo/Seo';
import { JsonLd } from '../../seo/JsonLd';
import { breadcrumbJsonLd, metaDescription, productJsonLd } from '../../seo/structuredData';

/**
 * The product data the build wrote into this page (src/seo/prerender.ts), if it is for this slug.
 * It lets the page show at once instead of waiting for the API, which can be slow to wake.
 */
const readPrerenderedProduct = (slug: string): Product | null => {
  if (typeof document === 'undefined') return null;
  const el = document.getElementById('prerender-product');
  if (!el?.textContent) return null;
  try {
    const data = JSON.parse(el.textContent) as Product;
    return data?.slug === slug ? data : null;
  } catch {
    return null;
  }
};

/** Standalone, indexable product page at /products/:slug. */
export const ProductPage: React.FC = () => {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { addToCart } = useCart();

  const [product, setProduct] = useState<Product | null>(() => readPrerenderedProduct(slug));
  const [related, setRelated] = useState<Product[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'not-found' | 'error'>(() =>
    readPrerenderedProduct(slug) ? 'ready' : 'loading'
  );

  useEffect(() => {
    let cancelled = false;
    // Keep showing the pre-built copy while the live price and stock load.
    const snapshot = readPrerenderedProduct(slug);
    if (snapshot) {
      setProduct(snapshot);
      setStatus('ready');
    } else {
      setStatus('loading');
    }
    setRelated([]);

    publicApi
      .getProduct(slug)
      .then((res) => {
        if (cancelled) return;
        if (res.success && res.data) {
          setProduct(res.data);
          setStatus('ready');
        } else {
          setStatus('not-found');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.response?.status === 404) setStatus('not-found');
        else if (!snapshot) setStatus('error'); // a network error keeps the pre-built copy on screen
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Related products from the same category
  useEffect(() => {
    if (!product) return;
    let cancelled = false;
    publicApi
      .getProducts({ category_id: product.category_id, limit: 9 })
      .then((res) => {
        if (!cancelled && res.success && res.data) {
          setRelated(res.data.filter((p) => p.id !== product.id).slice(0, 8));
        }
      })
      .catch(() => {
        // Related products are optional
      });
    return () => {
      cancelled = true;
    };
  }, [product]);

  const handleAddToCart = async (p: Product, qty: number) => {
    await addToCart(p.id, qty);
  };

  const categoryHref = product?.category_slug ? `/categories/${product.category_slug}` : '/shop';

  const crumbs = useMemo(() => {
    if (!product) return [];
    return [
      { name: 'Home', path: '/' },
      { name: 'Shop', path: '/shop' },
      { name: product.category_name, path: categoryHref },
      { name: product.name, path: `/products/${product.slug}` },
    ];
  }, [product, categoryHref]);

  if (status === 'loading') {
    return (
      <>
        {/* No <Seo> while loading: keep the tags the server already filled in for this product. */}
        <div className="min-h-[50vh] flex items-center justify-center">
          <Spinner />
        </div>
      </>
    );
  }

  if (status !== 'ready' || !product) {
    return (
      <>
        <Seo title={status === 'not-found' ? 'Product Not Found' : 'Product Unavailable'} noindex />
        <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <PackageX className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-black text-slate-900">
            {status === 'not-found' ? 'Product not found' : 'Could not load this product'}
          </h1>
          <p className="text-sm text-slate-500">
            {status === 'not-found'
              ? 'This product may have been removed or is no longer available.'
              : 'Please check your connection and try again.'}
          </p>
          <Link
            to="/shop"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2C6291] text-white text-sm font-bold hover:bg-[#235077]"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Shop
          </Link>
        </div>
      </>
    );
  }

  const primaryImage = product.images?.find((img) => img.is_primary) || product.images?.[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <Seo
        title={`${product.name} – ${product.category_name}`}
        description={metaDescription(product)}
        canonicalPath={`/products/${product.slug}`}
        image={primaryImage?.image_url}
        type="product"
      />
      <JsonLd id="product" data={productJsonLd(product)} />
      <JsonLd id="breadcrumb" data={breadcrumbJsonLd(crumbs)} />

      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-400">
        {crumbs.map((c, idx) => (
          <React.Fragment key={c.path}>
            {idx > 0 && <span className="text-slate-300">/</span>}
            {idx < crumbs.length - 1 ? (
              <Link to={c.path} className="hover:text-[#2C6291] transition-colors">
                {c.name}
              </Link>
            ) : (
              <span className="text-slate-700 line-clamp-1" aria-current="page">
                {c.name}
              </span>
            )}
          </React.Fragment>
        ))}
      </nav>

      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-6">
        <ProductDetails product={product} onAddToCart={handleAddToCart} headingLevel="h1" />
      </section>

      {related.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-black text-slate-900">More in {product.category_name}</h2>
            <Link to={categoryHref} className="text-xs font-bold text-[#2C6291] hover:underline">
              View all
            </Link>
          </div>
          <ProductGrid>
            {related.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                onAddToCart={handleAddToCart}
                onQuickView={(rel) => navigate(`/products/${rel.slug}`)}
              />
            ))}
          </ProductGrid>
        </section>
      )}
    </div>
  );
};
