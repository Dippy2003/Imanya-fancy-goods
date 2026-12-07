import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Crown,
  CreditCard,
  Layers,
  MessageCircle,
  Minus,
  PackageCheck,
  Percent,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Truck,
  Store,
  Gift,
} from 'lucide-react';
import { Product, Category } from '../../../types';
import { ProductCard, ProductGrid } from './ProductCard';
import { formatCurrency } from '../../../utils/formatters';
import { CONTACT, DELIVERY, FREE_SHIPPING_THRESHOLD } from '../../../config/store';
import { ALL_FAQS } from '../../info/faqContent';

interface CustomerHomePageProps {
  categories: Category[];
  products: Product[];
  onSelectCategory: (categoryId: number | null) => void;
  onNavigateTab: (tab: any) => void;
  onAddToCart: (product: Product, quantity: number) => Promise<void>;
  onQuickView: (product: Product) => void;
  isCatalogLoading: boolean;
}

const imageOf = (p?: Product) => {
  const imgs = p?.images || [];
  return (imgs.find((i) => i.is_primary) || imgs[0])?.image_url;
};

const priceOf = (p: Product) => (p.is_discount_active && p.discounted_price ? p.discounted_price : p.selling_price);

/** Small rounded label above each section heading. */
const Eyebrow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="inline-block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#4C9091]">{children}</span>
);

export const CustomerHomePage: React.FC<CustomerHomePageProps> = ({
  categories,
  products,
  onSelectCategory,
  onNavigateTab,
  onAddToCart,
  onQuickView,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const withPhotos = useMemo(() => products.filter((p) => imageOf(p)), [products]);
  const heroProducts = withPhotos.slice(0, 3);
  const spotlight = withPhotos[0] || products[0];
  const spotlightList = products.filter((p) => p.id !== spotlight?.id).slice(0, 3);
  const deals = products.filter((p) => p.is_discount_active);

  // One photo and a product count per category, taken from the loaded catalog
  const categoryCards = useMemo(
    () =>
      categories.map((c) => {
        const items = products.filter((p) => p.category_id === c.id);
        return { category: c, count: items.length, image: imageOf(items.find((p) => imageOf(p))) };
      }),
    [categories, products],
  );

  const faqs = ALL_FAQS.slice(0, 5);

  return (
    <div className="space-y-20 sm:space-y-28 pb-12 font-sans text-slate-900">
      {/* ===================================================================== */}
      {/* 1. HERO                                                               */}
      {/* ===================================================================== */}
      <section className="relative overflow-hidden rounded-[2rem] border border-white bg-gradient-to-br from-[#E6EEF6] via-[#F7F9FC] to-[#E3F1EF] shadow-[0_30px_80px_-40px_rgba(44,98,145,0.45)]">
        {/* soft light */}
        <div className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-[#2C6291]/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 right-0 h-[28rem] w-[28rem] rounded-full bg-[#9AC640]/20 blur-3xl" />
        <div className="pointer-events-none absolute top-10 right-1/3 h-64 w-64 rounded-full bg-[#4C9091]/15 blur-3xl" />

        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-10 px-6 py-10 sm:px-10 sm:py-14 lg:px-14 lg:py-20">
          {/* Left: message */}
          <div className="lg:col-span-6 flex flex-col justify-center motion-safe:animate-fade-up">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white bg-white/70 py-1 pl-1 pr-3 text-xs text-slate-600 shadow-sm backdrop-blur">
              <span className="rounded-full bg-[#2C6291] px-2 py-0.5 text-[11px] font-bold text-white">New</span>
              <span>
                Island-wide delivery with <strong className="text-slate-900">{DELIVERY.couriers.join(' & ')}</strong>
              </span>
            </div>

            <h1 className="mt-6 font-display text-4xl sm:text-5xl lg:text-6xl font-light leading-[1.05] tracking-tight text-slate-800">
              Fancy goods for <span className="font-extrabold text-slate-900">every shop</span>
              <br />
              <span className="bg-gradient-to-r from-[#2C6291] via-[#4C9091] to-[#6F9128] bg-clip-text font-extrabold text-transparent">
                at import prices
              </span>
            </h1>

            <p className="mt-5 max-w-md text-sm sm:text-base leading-relaxed text-slate-600">
              Gifts, jewellery, hair accessories and stationery, straight from our Pettah warehouse to your door. Order online, pay by bank
              transfer and confirm on WhatsApp.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                onClick={() => onNavigateTab('shop')}
                className="group inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2C6291] to-[#3D7FB4] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#2C6291]/30 transition hover:shadow-xl hover:shadow-[#2C6291]/40 active:scale-[0.98]"
              >
                Shop now
                <span className="grid h-5 w-5 place-items-center rounded-md bg-white/20 transition group-hover:translate-x-0.5">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>
              <a
                href={CONTACT.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
              >
                <MessageCircle className="h-4 w-4 text-emerald-600" />
                Ask on WhatsApp
              </a>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-4 text-xs text-slate-500 sm:flex sm:items-center sm:gap-8">
              <div>
                <p className="font-display text-xl sm:text-2xl font-bold text-slate-900">{products.length || '—'}</p>
                <p>products in stock</p>
              </div>
              <div className="hidden h-8 w-px bg-slate-200 sm:block" />
              <div>
                <p className="font-display text-xl sm:text-2xl font-bold text-slate-900">{categories.length || '—'}</p>
                <p>categories</p>
              </div>
              <div className="hidden h-8 w-px bg-slate-200 sm:block" />
              <div>
                <p className="font-display text-xl sm:text-2xl font-bold text-slate-900">{DELIVERY.days}</p>
                <p>delivery time</p>
              </div>
            </div>
          </div>

          {/* Right: arched product windows with a floating order card */}
          <div className="lg:col-span-6 relative min-h-[340px] sm:min-h-[420px]">
            <div className="absolute inset-0 grid grid-cols-3 items-end gap-3 sm:gap-4">
              {[0, 1, 2].map((i) => {
                const p = heroProducts[i];
                const src = imageOf(p);
                return (
                  <div
                    key={i}
                    className={`relative overflow-hidden rounded-t-full border-4 border-white bg-gradient-to-b from-[#DCE8F2] to-[#EAF3E0] shadow-xl ${
                      i === 1 ? 'h-[92%]' : 'h-[74%]'
                    }`}
                  >
                    {src ? (
                      <img src={src} alt={p?.name} className="h-full w-full object-cover" loading="eager" />
                    ) : (
                      <div className="grid h-full w-full place-items-center">
                        <img src="/logo.png" alt="" className="h-16 w-16 rounded-full bg-white object-contain p-1 opacity-80" />
                      </div>
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/15 to-transparent" />
                  </div>
                );
              })}
            </div>

            {spotlight && (
              <div className="absolute right-0 top-2 sm:-right-2 w-[78%] max-w-[300px] rounded-2xl border border-white/80 bg-white/80 p-4 shadow-2xl shadow-slate-900/10 backdrop-blur-xl motion-safe:animate-float">
                <div className="flex items-center gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#2C6291]/20 bg-[#EBF2F7] ring-2 ring-[#2C6291]/10">
                    {imageOf(spotlight) ? (
                      <img src={imageOf(spotlight)} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <ShoppingBag className="m-4 h-6 w-6 text-[#2C6291]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-800">{spotlight.name}</p>
                    <p className="text-[11px] text-slate-400">Min. order {spotlight.min_order_quantity || 1}</p>
                    <p className="font-display text-lg font-bold text-slate-900">{formatCurrency(priceOf(spotlight))}</p>
                  </div>
                </div>
                {spotlightList.length > 0 && (
                  <div className="mt-3 border-t border-slate-100 pt-2">
                    <div className="flex justify-between pb-1 text-[10px] uppercase tracking-wider text-slate-400">
                      <span>Also popular</span>
                      <span>Price</span>
                    </div>
                    {spotlightList.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => onQuickView(p)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1.5 text-left text-[11px] hover:bg-slate-50"
                      >
                        <span className="truncate text-slate-600">{p.name}</span>
                        <span className="shrink-0 font-semibold text-slate-900">{formatCurrency(priceOf(p))}</span>
                      </button>
                    ))}
                  </div>
                )}
                <button
                  onClick={() => onQuickView(spotlight)}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  <ShoppingCart className="h-3.5 w-3.5" />
                  View product
                </button>
              </div>
            )}

            <div className="absolute -bottom-2 left-0 flex items-center gap-2 rounded-full border border-white bg-white/85 px-3 py-1.5 text-[11px] font-medium text-slate-600 shadow-lg backdrop-blur">
              <span className="flex h-2 w-2 rounded-full bg-emerald-500" />
              Free delivery over {formatCurrency(FREE_SHIPPING_THRESHOLD)}
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 2. INTRO STATEMENT + 3 FEATURE CARDS                                  */}
      {/* ===================================================================== */}
      <section className="mx-auto max-w-4xl text-center">
        <Eyebrow>Why Imanya</Eyebrow>
        <p className="mt-4 font-display text-2xl sm:text-3xl lg:text-4xl font-medium leading-snug text-slate-800">
          Imanya helps shops{' '}
          <span className="inline-grid h-9 w-9 -translate-y-1 place-items-center rounded-xl bg-[#EBF2F7] align-middle text-[#2C6291] shadow-sm">
            <Store className="h-5 w-5" />
          </span>{' '}
          and gift sellers{' '}
          <span className="inline-grid h-9 w-9 -translate-y-1 place-items-center rounded-xl bg-[#F4F9EC] align-middle text-[#6F9128] shadow-sm">
            <Gift className="h-5 w-5" />
          </span>{' '}
          stock up on fancy goods{' '}
          <span className="text-slate-400">in one place, with honest prices and fast island-wide delivery.</span>
        </p>
      </section>

      <section className="relative">
        <div className="absolute inset-x-0 bottom-0 h-1/2 rounded-3xl bg-gradient-to-r from-[#2C6291] via-[#4C9091] to-[#9AC640] opacity-90 sm:inset-x-10" />
        <div className="relative grid grid-cols-1 gap-4 px-4 pb-6 sm:grid-cols-3 sm:px-16 sm:pb-8">
          {[
            {
              icon: Truck,
              title: 'Island-wide delivery',
              text: `${DELIVERY.couriers.join(' & ')} to all districts in ${DELIVERY.days}.`,
              tint: 'bg-[#EBF2F7] text-[#2C6291]',
            },
            {
              icon: CreditCard,
              title: 'Simple bank payments',
              text: 'Pay by bank transfer or deposit, no card needed.',
              tint: 'bg-[#EEF6F6] text-[#4C9091]',
            },
            {
              icon: MessageCircle,
              title: 'Confirm on WhatsApp',
              text: 'Send your slip and we pack your order right away.',
              tint: 'bg-[#F4F9EC] text-[#6F9128]',
            },
          ].map(({ icon: Icon, title, text, tint }) => (
            <div
              key={title}
              className="rounded-2xl border border-white bg-white/90 p-5 text-center shadow-xl shadow-slate-900/5 backdrop-blur transition hover:-translate-y-1"
            >
              <span className={`mx-auto grid h-11 w-11 place-items-center rounded-xl ${tint}`}>
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-3 font-display text-sm font-bold text-slate-900">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 3. SHOP BY CATEGORY                                                   */}
      {/* ===================================================================== */}
      <section>
        <div className="text-center">
          <Eyebrow>Categories</Eyebrow>
          <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight">Find what your shop needs</h2>
          <p className="mt-2 text-sm text-slate-500">Pick a category to see everything we have in stock.</p>
        </div>

        {categoryCards.length > 0 ? (
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {categoryCards.slice(0, 8).map(({ category, count, image }) => (
              <button
                key={category.id}
                onClick={() => onSelectCategory(category.id)}
                className="group relative aspect-[4/5] overflow-hidden rounded-3xl border border-slate-200/70 bg-gradient-to-b from-[#EEF3F8] to-[#F4F9EC] text-left shadow-sm transition hover:-translate-y-1 hover:shadow-xl"
              >
                {image ? (
                  <img
                    src={image}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                ) : (
                  <Layers className="absolute left-1/2 top-1/3 h-12 w-12 -translate-x-1/2 text-[#4C9091]/40" />
                )}
                <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-2xl border border-white/70 bg-white/85 px-3 py-2.5 backdrop-blur-md">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{category.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {count} {count === 1 ? 'product' : 'products'}
                    </p>
                  </div>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-slate-900 text-white transition group-hover:bg-[#2C6291]">
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-10 rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            Categories will appear here once they are added.
          </p>
        )}

        {categoryCards.length > 8 && (
          <div className="mt-6 text-center">
            <button
              onClick={() => onNavigateTab('categories')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2C6291] hover:underline"
            >
              See all {categoryCards.length} categories <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* 4. DEALS (only when the admin has discounts on)                        */}
      {/* ===================================================================== */}
      {deals.length > 0 && (
        <section className="rounded-[2rem] bg-gradient-to-br from-rose-50 via-white to-amber-50 p-6 sm:p-10 border border-rose-100">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
                <Percent className="h-3 w-3" /> On sale now
              </span>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight">Deals & offers</h2>
            </div>
            <button onClick={() => onNavigateTab('shop')} className="text-sm font-semibold text-[#2C6291] hover:underline">
              See all deals
            </button>
          </div>
          <ProductGrid>
            {deals.slice(0, 8).map((p) => (
              <ProductCard key={`deal-${p.id}`} product={p} onAddToCart={onAddToCart} onQuickView={onQuickView} />
            ))}
          </ProductGrid>
        </section>
      )}

      {/* ===================================================================== */}
      {/* 5. FEATURED PRODUCTS                                                  */}
      {/* ===================================================================== */}
      <section>
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow>Just in</Eyebrow>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight">Featured products</h2>
          </div>
          <button
            onClick={() => onNavigateTab('shop')}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50"
          >
            View all products
            <span className="grid h-5 w-5 place-items-center rounded-md bg-[#2C6291] text-white">
              <ArrowRight className="h-3 w-3" />
            </span>
          </button>
        </div>

        {products.length > 0 ? (
          <ProductGrid>
            {products.slice(0, 8).map((p) => (
              <ProductCard key={p.id} product={p} onAddToCart={onAddToCart} onQuickView={onQuickView} />
            ))}
          </ProductGrid>
        ) : (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center">
            <ShoppingBag className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-2 text-sm text-slate-500">Products will appear here once they are added.</p>
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* 6. HOW ORDERING WORKS (bento)                                         */}
      {/* ===================================================================== */}
      <section>
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <Eyebrow>How it works</Eyebrow>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight">Ordering in four easy steps</h2>
          </div>
          <Link
            to="/faq"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Read the FAQ <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="relative overflow-hidden rounded-3xl border border-slate-200/70 bg-gradient-to-br from-[#EBF2F7] to-white p-6 md:col-span-2">
            <span className="text-xs font-semibold text-[#2C6291]">01 — 02</span>
            <h3 className="mt-2 font-display text-xl font-bold">Pick your products and check out</h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Add items to your cart in the quantities you need. You can order as a guest or with an account.
            </p>
            {/* mini cart mock built from real products */}
            <div className="mt-6 max-w-md rounded-2xl border border-white bg-white/90 p-3 shadow-lg backdrop-blur">
              <div className="flex items-center justify-between px-1 pb-2 text-[10px] uppercase tracking-wider text-slate-400">
                <span>Your cart</span>
                <span>Qty</span>
              </div>
              {(withPhotos.length ? withPhotos : products).slice(0, 3).map((p, i) => (
                <div key={p.id} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
                  <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                    {imageOf(p) && <img src={imageOf(p)} alt="" className="h-full w-full object-cover" />}
                  </div>
                  <span className="flex-1 truncate text-xs text-slate-700">{p.name}</span>
                  <span className="text-xs font-semibold text-slate-900">{(p.min_order_quantity || 1) * (i + 1)}</span>
                </div>
              ))}
              {products.length === 0 && <p className="px-1 py-3 text-xs text-slate-400">Your products will show here.</p>}
              <button
                onClick={() => onNavigateTab('shop')}
                className="mt-2 w-full rounded-xl bg-gradient-to-r from-[#2C6291] to-[#3D7FB4] py-2 text-xs font-semibold text-white"
              >
                Start shopping
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-slate-200/70 bg-gradient-to-br from-[#F4F9EC] to-white p-6">
            <div>
              <span className="text-xs font-semibold text-[#6F9128]">03</span>
              <h3 className="mt-2 font-display text-xl font-bold">Pay and send the slip</h3>
              <p className="mt-1 text-sm text-slate-500">Transfer to our bank account and send the slip on WhatsApp.</p>
            </div>
            <a
              href={CONTACT.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex w-fit items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" /> {CONTACT.whatsappDisplay}
            </a>
          </div>

          <div className="rounded-3xl border border-slate-200/70 bg-gradient-to-br from-[#EEF6F6] to-white p-6 md:col-span-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-[#4C9091] shadow-sm">
                <PackageCheck className="h-6 w-6" />
              </span>
              <div>
                <span className="text-xs font-semibold text-[#4C9091]">04</span>
                <h3 className="font-display text-xl font-bold">We confirm, pack and deliver</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Your order is on its way with {DELIVERY.couriers.join(' or ')}. Track it any time.
                </p>
              </div>
            </div>
            <Link
              to="/track-order"
              className="inline-flex w-fit items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50"
            >
              Track an order <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 7. MEMBERSHIP                                                         */}
      {/* ===================================================================== */}
      <section className="relative overflow-hidden rounded-[2rem] border border-[#9AC640]/30 bg-gradient-to-r from-[#F4F9EC] via-white to-[#EBF2F7] p-6 sm:p-10">
        <div className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 rounded-full bg-[#9AC640]/25 blur-3xl" />
        <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#6F9128]">
              <Crown className="h-4 w-4" /> Loyalty rewards
            </span>
            <h3 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight">Every order moves you up a tier</h3>
            <p className="mt-2 text-sm text-slate-600">
              Go from Bronze to Silver, Gold and Platinum as you shop, and unlock better benefits along the way.
            </p>
          </div>
          <button
            onClick={() => onNavigateTab('membership')}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#6F9128] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#9AC640]/30 transition hover:bg-[#5f7d22]"
          >
            <Award className="h-4 w-4" /> See membership tiers
          </button>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 8. FAQ                                                                */}
      {/* ===================================================================== */}
      <section className="mx-auto max-w-3xl">
        <div className="text-center">
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">Questions? We have answers.</h2>
          <p className="mt-2 text-sm text-slate-500">The things customers ask us most.</p>
        </div>
        <div className="mt-8 space-y-2">
          {faqs.map((f, i) => {
            const open = openFaq === i;
            return (
              <div
                key={f.question}
                className={`rounded-2xl border transition ${open ? 'border-slate-200 bg-white shadow-lg shadow-slate-900/5' : 'border-transparent'}`}
              >
                <button
                  onClick={() => setOpenFaq(open ? null : i)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                  aria-expanded={open}
                >
                  <span className={`text-sm font-semibold ${open ? 'text-slate-900' : 'text-slate-600'}`}>{f.question}</span>
                  <span
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg ${open ? 'bg-[#2C6291] text-white' : 'text-slate-400'}`}
                  >
                    {open ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  </span>
                </button>
                {open && <p className="px-5 pb-5 text-sm leading-relaxed text-slate-500">{f.answer}</p>}
              </div>
            );
          })}
        </div>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 text-center sm:flex-row sm:gap-6">
          <div className="text-sm">
            <p className="text-slate-400">Still have a question?</p>
            <p className="font-semibold text-slate-800">Message us on WhatsApp</p>
          </div>
          <a
            href={CONTACT.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50"
          >
            Contact us <ArrowRight className="h-4 w-4 text-[#2C6291]" />
          </a>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 9. CLOSING CALL TO ACTION                                             */}
      {/* ===================================================================== */}
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-b from-white via-[#EAF1F8] to-[#DDEBE6] px-6 pt-14 pb-16 text-center sm:pt-20 sm:pb-24">
        <div className="pointer-events-none absolute bottom-0 left-1/2 h-64 w-[140%] -translate-x-1/2 rounded-[100%] bg-gradient-to-t from-[#9AC640]/25 to-transparent blur-2xl" />
        <div className="relative">
          <div className="mx-auto flex w-fit -space-x-2">
            {[
              ['bg-[#EBF2F7] text-[#2C6291]', ShoppingBag],
              ['bg-white text-[#4C9091] scale-110 z-10', Sparkles],
              ['bg-[#F4F9EC] text-[#6F9128]', Gift],
            ].map(([cls, Icon], i) => {
              const I = Icon as typeof ShoppingBag;
              return (
                <span key={i} className={`grid h-11 w-11 place-items-center rounded-xl border border-white shadow-md ${cls as string}`}>
                  <I className="h-5 w-5" />
                </span>
              );
            })}
          </div>
          <h2 className="mx-auto mt-6 max-w-2xl font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900">
            Stock your shelves with <span className="text-[#2C6291]">Imanya</span>
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm text-slate-500">
            New products arrive every week. Browse the full catalogue and order in minutes.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => onNavigateTab('shop')}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2C6291] to-[#3D7FB4] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#2C6291]/30 hover:shadow-xl"
            >
              Shop now <ArrowRight className="h-4 w-4" />
            </button>
            <button
              onClick={() => onNavigateTab('categories')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
            >
              Browse categories
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
