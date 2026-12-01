import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, FolderX } from 'lucide-react';
import { publicApi } from '../../services/endpoints';
import { Category, Product } from '../../types';
import { useCart } from '../cart/CartContext';
import { Spinner } from '../../components/ui/Spinner';
import { CustomerHeader } from '../customer/components/CustomerHeader';
import { ProductCard, ProductGrid } from '../customer/components/ProductCard';
import { Seo } from '../../seo/Seo';
import { JsonLd } from '../../seo/JsonLd';
import { breadcrumbJsonLd, categoryJsonLd, categoryMetaDescription } from '../../seo/structuredData';

const PAGE_SIZE = 24;

/** Standalone, indexable category page at /categories/:slug (?page=N for pagination). */
export const CategoryPage: React.FC = () => {
  const { slug = '' } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToCart } = useCart();

  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

  const [category, setCategory] = useState<Category | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'not-found' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');

    (async () => {
      try {
        const catRes = await publicApi.getCategory(slug);
        if (cancelled) return;
        if (!catRes.success || !catRes.data) {
          setStatus('not-found');
          return;
        }
        const prodRes = await publicApi.getProducts({ category_id: catRes.data.id, page, limit: PAGE_SIZE });
        if (cancelled) return;
        setCategory(catRes.data);
        setProducts(prodRes.data || []);
        setTotalPages(Math.max(1, prodRes.meta?.total_pages || 1));
        setTotalItems(prodRes.meta?.total_items ?? (prodRes.data || []).length);
        setStatus('ready');
      } catch (err: any) {
        if (!cancelled) setStatus(err?.response?.status === 404 ? 'not-found' : 'error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [slug, page]);

  const handleAddToCart = async (p: Product, qty: number) => {
    await addToCart(p.id, qty);
  };

  if (status === 'loading') {
    return (
      <>
        {/* No <Seo> while loading: keep the tags the server already filled in for this category. */}
        <div className="min-h-[50vh] flex items-center justify-center">
          <Spinner />
        </div>
      </>
    );
  }

  if (status !== 'ready' || !category) {
    return (
      <>
        <Seo title={status === 'not-found' ? 'Category Not Found' : 'Category Unavailable'} noindex />
        <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <FolderX className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-black text-slate-900">
            {status === 'not-found' ? 'Category not found' : 'Could not load this category'}
          </h1>
          <Link
            to="/categories"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2C6291] text-white text-sm font-bold hover:bg-[#235077]"
          >
            <ArrowLeft className="h-4 w-4" /> All Categories
          </Link>
        </div>
      </>
    );
  }

  const basePath = `/categories/${category.slug}`;
  const pageHref = (n: number) => (n <= 1 ? basePath : `${basePath}?page=${n}`);
  const crumbs = [
    { name: 'Home', path: '/' },
    { name: 'Categories', path: '/categories' },
    { name: category.name, path: basePath },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <Seo
        title={page > 1 ? `${category.name} – Page ${page}` : `${category.name} – Wholesale & Retail`}
        description={categoryMetaDescription(category)}
        canonicalPath={pageHref(page)}
      />
      <JsonLd id="category" data={categoryJsonLd(category, products)} />
      <JsonLd id="breadcrumb" data={breadcrumbJsonLd(crumbs)} />

      <CustomerHeader
        title={category.name}
        subtitle={
          category.description ||
          `${totalItems} product${totalItems === 1 ? '' : 's'} available at wholesale and retail prices.`
        }
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: 'Categories', href: '/categories' },
          { label: category.name },
        ]}
      />

      {products.length === 0 ? (
        <p className="text-sm text-slate-500 text-center py-12">No products in this category right now.</p>
      ) : (
        <ProductGrid>
          {products.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              onAddToCart={handleAddToCart}
              onQuickView={(prod) => navigate(`/products/${prod.slug}`)}
            />
          ))}
        </ProductGrid>
      )}

      {totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-center gap-3 pt-2">
          {page > 1 ? (
            <Link
              to={pageHref(page - 1)}
              rel="prev"
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:border-[#2C6291] hover:text-[#2C6291]"
            >
              <ChevronLeft className="h-4 w-4" /> Previous
            </Link>
          ) : (
            <span className="w-[86px]" />
          )}
          <span className="text-xs font-semibold text-slate-500">
            Page {page} of {totalPages}
          </span>
          {page < totalPages ? (
            <Link
              to={pageHref(page + 1)}
              rel="next"
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:border-[#2C6291] hover:text-[#2C6291]"
            >
              Next <ChevronRight className="h-4 w-4" />
            </Link>
          ) : (
            <span className="w-[86px]" />
          )}
        </nav>
      )}
    </div>
  );
};
