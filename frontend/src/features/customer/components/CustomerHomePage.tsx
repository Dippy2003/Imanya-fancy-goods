import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Crown,
  Diamond,
  Flower2,
  Gem,
  Gift,
  Glasses,
  Heart,
  Palette,
  Pencil,
  Ribbon,
  Scissors,
  Sparkles,
  Star,
  Watch,
  Award,
  CreditCard,
  Layers,
  MessageCircle,
  Minus,
  PackageCheck,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Wallet,
} from 'lucide-react';
import { Product, Category } from '../../../types';
import { ProductCard, ProductGrid } from './ProductCard';
import { CONTACT, DELIVERY } from '../../../config/store';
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

const couriers = DELIVERY.couriers.join(' & ');

/** Drop a photo at frontend/public/hero.jpg to show it behind the hero text. */
const HERO_PHOTO = '/hero.jpg';

const WALLPAPER_ICONS = [Gift, Gem, Sparkles, Pencil, Heart, ShoppingBag, Star, Crown, Watch, Glasses, Palette, Ribbon, Flower2, Scissors, Diamond];

/** Heading used by every section, so they all line up the same way. */
const SectionHeader: React.FC<{ title: string; subtitle?: string; action?: React.ReactNode }> = ({ title, subtitle, action }) => (
  <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-[#555555] pb-5">
    <div>
      <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">{title}</h2>
      {subtitle && <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>}
    </div>
    {action}
  </div>
);

const TextLink: React.FC<{ onClick: () => void; children: React.ReactNode }> = ({ onClick, children }) => (
  <button
    onClick={onClick}
    className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#2C6291] hover:text-[#1C4263]"
  >
    {children}
    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
  </button>
);

const CATEGORY_TINTS = ['bg-[#EBF2F7] text-[#2C6291]', 'bg-[#EEF6F6] text-[#4C9091]', 'bg-[#F4F9EC] text-[#6F9128]', 'bg-amber-50 text-amber-700'];

const TIERS = [
  { name: 'Bronze', tone: 'from-amber-600 to-amber-800' },
  { name: 'Silver', tone: 'from-slate-300 to-slate-500' },
  { name: 'Gold', tone: 'from-yellow-400 to-amber-500' },
  { name: 'Platinum', tone: 'from-sky-300 to-indigo-500' },
];

const STEPS = [
  { icon: ShoppingCart, title: 'Choose your products', text: 'Add items to your cart in the quantities you need.' },
  { icon: PackageCheck, title: 'Place your order', text: 'Check out as a guest or with your customer account.' },
  { icon: Wallet, title: 'Pay by bank transfer', text: 'Transfer the amount and send us the slip on WhatsApp.' },
  { icon: Truck, title: 'We deliver', text: `Packed and sent with ${couriers}, usually in ${DELIVERY.days}.` },
];

export const CustomerHomePage: React.FC<CustomerHomePageProps> = ({
  categories,
  products,
  onSelectCategory,
  onNavigateTab,
  onAddToCart,
  onQuickView,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroPhoto, setHeroPhoto] = useState(false);

  // Only show the hero photo layer once the file has actually loaded
  useEffect(() => {
    const img = new Image();
    img.onload = () => setHeroPhoto(true);
    img.src = HERO_PHOTO;
  }, []);
  const deals = products.filter((p) => p.is_discount_active);

  const categoryCards = useMemo(() => {
    const cards = categories.map((c) => {
      const items = products.filter((p) => p.category_id === c.id);
      return { category: c, count: items.length, image: imageOf(items.find((p) => imageOf(p))) };
    });
    // categories with products first
    return [...cards].sort((a, b) => Number(b.count > 0) - Number(a.count > 0));
  }, [categories, products]);

  const faqs = ALL_FAQS.slice(0, 5);

  return (
    <div className="space-y-16 sm:space-y-20 pb-12 font-sans text-slate-900 dark:text-[#FFFFFF]">
      {/* ===================================================================== */}
      {/* 1. HERO (full width)                                                  */}
      {/* ===================================================================== */}
      <section className="relative left-1/2 -mt-6 flex w-screen -translate-x-1/2 flex-col overflow-hidden border-b border-slate-200 dark:border-[#555555] bg-[#F4F8FB] dark:bg-[#111111] min-h-[calc(100svh-4rem)] sm:min-h-[calc(100svh-70px)]">
        {/* Optional real photo: put a file at frontend/public/hero.jpg and it shows here automatically */}
        {heroPhoto && (
          <>
            <img
              src={HERO_PHOTO}
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 bg-white/75" />
          </>
        )}

        {/* soft brand-colour glows */}
        <div className="pointer-events-none absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-[#2C6291]/20 blur-[110px]" />
        <div className="pointer-events-none absolute -right-32 top-1/4 h-[30rem] w-[30rem] rounded-full bg-[#4C9091]/20 blur-[110px]" />
        <div className="pointer-events-none absolute -bottom-40 left-1/3 h-[28rem] w-[40rem] rounded-full bg-[#9AC640]/20 blur-[110px]" />

        {/* wallpaper of fancy-goods line icons, clear in the middle behind the text */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid grid-cols-6 grid-rows-[repeat(9,minmax(0,1fr))] place-items-center sm:grid-cols-9 sm:grid-rows-6 lg:grid-cols-12 [mask-image:radial-gradient(ellipse_55%_50%_at_50%_45%,transparent_35%,black_85%)]"
        >
          {Array.from({ length: 72 }, (_, i) => {
            const Icon = WALLPAPER_ICONS[(i * 7) % WALLPAPER_ICONS.length];
            return (
              <Icon
                key={i}
                className={`h-6 w-6 sm:h-7 sm:w-7 ${i % 3 === 0 ? 'text-[#4C9091]' : i % 3 === 1 ? 'text-[#2C6291]' : 'text-[#6F9128]'}`}
                strokeWidth={1.4}
                style={{ transform: `rotate(${((i * 37) % 50) - 25}deg)`, opacity: 0.16 + ((i * 13) % 5) * 0.03 }}
              />
            );
          })}
        </div>

        <div className="relative flex flex-1 items-center justify-center px-6 py-16">
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center motion-safe:animate-fade-up">
            <p className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-4 py-1.5 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.14em] text-[#4C9091] shadow-sm backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-[#9AC640]" />
              Wholesale &amp; retail<span className="hidden sm:inline">&nbsp;· Pettah, Colombo</span>
            </p>

            <h1 className="mt-6 font-display text-[2.6rem] leading-[1.05] sm:text-6xl lg:text-7xl font-bold tracking-tight text-slate-900">
              Fancy goods for every shop, at{' '}
              <span className="relative whitespace-nowrap text-[#2C6291]">
                import prices
                <svg
                  aria-hidden="true"
                  viewBox="0 0 300 12"
                  preserveAspectRatio="none"
                  className="absolute -bottom-2 left-0 h-3 w-full text-[#9AC640]"
                >
                  <path d="M2 9C60 3 140 1 298 6" stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round" />
                </svg>
              </span>
            </h1>

            <p className="mt-7 max-w-xl text-base sm:text-lg leading-relaxed text-slate-600">
              Gifts, jewellery, hair accessories and stationery, sent from our Pettah warehouse to anywhere in Sri Lanka.
            </p>

            <div className="mt-10 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
              <button
                onClick={() => onNavigateTab('shop')}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#2C6291] px-8 py-4 text-sm font-semibold text-white shadow-lg shadow-[#2C6291]/25 transition hover:bg-[#235077] active:scale-[0.99] sm:w-auto"
              >
                Shop all products <ArrowRight className="h-4 w-4" />
              </button>
              <button
                onClick={() => onNavigateTab('categories')}
                className="inline-flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-8 py-4 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 sm:w-auto"
              >
                Browse categories
              </button>
            </div>
          </div>
        </div>

        {/* trust strip */}
        <div className="relative border-t border-slate-200/80 bg-white/85 backdrop-blur">
          <div className="mx-auto grid max-w-7xl grid-cols-1 divide-y divide-slate-200/80 px-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-6 lg:px-8">
            {[
              { icon: Truck, title: 'Island-wide delivery', text: `${couriers} · ${DELIVERY.days}` },
              { icon: CreditCard, title: 'Bank transfer payments', text: 'Transfer or cash deposit' },
              { icon: MessageCircle, title: 'WhatsApp order support', text: CONTACT.whatsappDisplay },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex items-center gap-3 px-2 py-4 sm:justify-center sm:px-0 sm:py-5">
                <Icon className="h-5 w-5 shrink-0 text-[#2C6291]" strokeWidth={1.75} />
                <div className="text-left">
                  <p className="text-sm font-semibold text-slate-900">{title}</p>
                  <p className="text-xs text-slate-500">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 2. CATEGORIES                                                          */}
      {/* ===================================================================== */}
      <section>
        <SectionHeader
          title="Shop by category"
          subtitle="Everything we have in stock, sorted by type."
          action={<TextLink onClick={() => onNavigateTab('categories')}>All categories</TextLink>}
        />

        {categoryCards.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {categoryCards.slice(0, 8).map(({ category, count, image }, i) => (
              <button
                key={category.id}
                onClick={() => onSelectCategory(category.id)}
                className="group flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-3 pr-4 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_12px_32px_-12px_rgba(15,23,42,0.18)]"
              >
                <div className={`grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-xl ${CATEGORY_TINTS[i % CATEGORY_TINTS.length]}`}>
                  {image ? (
                    <img src={image} alt="" loading="lazy" className="h-full w-full object-cover mix-blend-multiply" />
                  ) : (
                    <Layers className="h-6 w-6" strokeWidth={1.6} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900 group-hover:text-[#2C6291]">{category.name}</p>
                  <p className="text-xs text-slate-500">
                    {count} {count === 1 ? 'product' : 'products'}
                  </p>
                </div>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500 transition group-hover:bg-[#2C6291] group-hover:text-white">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
            Categories will appear here once they are added.
          </p>
        )}
      </section>

      {/* ===================================================================== */}
      {/* 3 + 4. OFFERS AND NEW PRODUCTS (white full-width band)                 */}
      {/* ===================================================================== */}
      <div className="relative left-1/2 w-screen -translate-x-1/2 border-y border-slate-200/80 bg-white">
        <div className="mx-auto max-w-7xl space-y-16 px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          {deals.length > 0 && (
            <section>
              <SectionHeader
                title="Current offers"
                subtitle="Discounted for a limited time."
                action={<TextLink onClick={() => onNavigateTab('shop')}>See all offers</TextLink>}
              />
              <ProductGrid>
                {deals.slice(0, 8).map((p) => (
                  <ProductCard key={`deal-${p.id}`} product={p} onAddToCart={onAddToCart} onQuickView={onQuickView} />
                ))}
              </ProductGrid>
            </section>
          )}

          <section>
            <SectionHeader
              title="New in stock"
              subtitle="The latest products added to our catalogue."
              action={<TextLink onClick={() => onNavigateTab('shop')}>View all products</TextLink>}
            />
            {products.length > 0 ? (
              <ProductGrid>
                {products.slice(0, 8).map((p) => (
                  <ProductCard key={p.id} product={p} onAddToCart={onAddToCart} onQuickView={onQuickView} />
                ))}
              </ProductGrid>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center">
                <ShoppingBag className="mx-auto h-8 w-8 text-slate-300" strokeWidth={1.5} />
                <p className="mt-2 text-sm text-slate-500">Products will appear here once they are added.</p>
              </div>
            )}
            {products.length > 8 && (
              <div className="mt-10 text-center">
                <button
                  onClick={() => onNavigateTab('shop')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-6 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
                >
                  Browse all {products.length} products <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 5. HOW ORDERING WORKS                                                 */}
      {/* ===================================================================== */}
      <section>
        <div className="mx-auto mb-12 max-w-xl text-center">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">How ordering works</h2>
          <p className="mt-2 text-sm text-slate-500">From your cart to your door in four simple steps.</p>
        </div>

        <ol className="relative grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          <div className="absolute left-[12.5%] right-[12.5%] top-7 hidden h-px bg-gradient-to-r from-[#2C6291]/30 via-[#4C9091]/30 to-[#9AC640]/40 lg:block" aria-hidden="true" />
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="relative flex flex-col items-center text-center">
              <div className="relative grid h-14 w-14 place-items-center rounded-2xl bg-white text-[#2C6291] shadow-[0_8px_24px_-10px_rgba(44,98,145,0.45)] ring-1 ring-slate-200">
                <Icon className="h-6 w-6" strokeWidth={1.75} />
                <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-[#2C6291] text-[11px] font-bold text-white ring-4 ring-slate-50">
                  {i + 1}
                </span>
              </div>
              <h3 className="mt-5 font-display text-base font-bold text-slate-900">{title}</h3>
              <p className="mt-1.5 max-w-[15rem] text-sm leading-relaxed text-slate-500">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ===================================================================== */}
      {/* 6. MEMBERSHIP                                                         */}
      {/* ===================================================================== */}
      <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white">
        <div className="grid grid-cols-1 lg:grid-cols-5">
          <div className="p-8 sm:p-10 lg:col-span-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F9EC] px-3 py-1 text-xs font-semibold text-[#6F9128]">
              <Award className="h-3.5 w-3.5" /> Loyalty membership
            </span>
            <h3 className="mt-4 font-display text-2xl sm:text-3xl font-bold tracking-tight">The more you order, the more you get</h3>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-600">
              Every registered customer earns a tier based on their orders. Move from Bronze to Platinum and unlock better
              benefits along the way.
            </p>
            <button
              onClick={() => onNavigateTab('membership')}
              className="mt-7 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#2C6291]"
            >
              See membership tiers <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 bg-gradient-to-br from-[#EEF3F8] to-[#F4F9EC] p-6 sm:p-8 lg:col-span-2">
            {TIERS.map((t, i) => (
              <div key={t.name} className="flex flex-col justify-between rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
                <span className={`grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br ${t.tone} text-white shadow-inner`}>
                  <Award className="h-4 w-4" />
                </span>
                <div className="mt-4">
                  <p className="font-display text-sm font-bold text-slate-900">{t.name}</p>
                  <p className="text-[11px] text-slate-500">Level {i + 1}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 7. FAQ                                                                */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 gap-10 lg:grid-cols-3">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">Common questions</h2>
          <p className="mt-2 text-sm text-slate-500">Can&apos;t find your answer? Message us and we&apos;ll help.</p>
          <a
            href={CONTACT.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            <MessageCircle className="h-4 w-4" /> Chat on WhatsApp
          </a>
          <div className="mt-4">
            <Link to="/faq" className="text-sm font-semibold text-[#2C6291] hover:underline">
              View all FAQs
            </Link>
          </div>
        </div>

        <div className="divide-y divide-slate-200 border-y border-slate-200 lg:col-span-2">
          {faqs.map((f, i) => {
            const open = openFaq === i;
            return (
              <div key={f.question}>
                <button
                  onClick={() => setOpenFaq(open ? null : i)}
                  className="flex w-full items-center justify-between gap-4 py-5 text-left"
                  aria-expanded={open}
                >
                  <span className="text-sm sm:text-base font-semibold text-slate-900">{f.question}</span>
                  {open ? (
                    <Minus className="h-4 w-4 shrink-0 text-[#2C6291]" />
                  ) : (
                    <Plus className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>
                {open && <p className="-mt-1 pb-5 pr-8 text-sm leading-relaxed text-slate-600">{f.answer}</p>}
              </div>
            );
          })}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 8. CLOSING CALL TO ACTION                                             */}
      {/* ===================================================================== */}
      <section className="relative overflow-hidden rounded-2xl bg-[#1C4263] px-6 py-14 text-center sm:py-16">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#4C9091]/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-[#2C6291]/60 blur-3xl" />
        <div className="relative">
          <h2 className="mx-auto max-w-2xl font-display text-2xl sm:text-4xl font-bold tracking-tight text-white">
            Ready to stock your shop?
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm text-slate-300">
            Browse the full catalogue and place your order in a few minutes.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              onClick={() => onNavigateTab('shop')}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-7 py-3.5 text-sm font-semibold text-[#1C4263] transition hover:bg-slate-100 sm:w-auto"
            >
              Shop all products <ArrowRight className="h-4 w-4" />
            </button>
            <a
              href={CONTACT.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-white/30 px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10 sm:w-auto"
            >
              <MessageCircle className="h-4 w-4" /> Ask on WhatsApp
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
