import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarCheck,
  Camera,
  Landmark,
  CheckCircle2,
  Clock,
  CodeXml,
  CookingPot,
  CreditCard,
  Gift,
  Mail,
  MapPin,
  MessageSquare,
  PackageCheck,
  PencilRuler,
  Phone,
  Search,
  ShieldCheck,
  Truck,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import { CustomerHeader } from '../customer/components/CustomerHeader';
import { JsonLd } from '../../seo/JsonLd';
import { SITE_URL, absoluteUrl } from '../../seo/siteConfig';
import { breadcrumbJsonLd } from '../../seo/structuredData';
import { CONTACT, DELIVERY, FREE_SHIPPING_THRESHOLD } from '../../config/store';
import { formatCurrency } from '../../utils/formatters';
import { ALL_FAQS, FAQ_GROUPS } from './faqContent';
import founderPhoto from '../../assets/founder-shehan-shafi.jpg';
import registrationCertificate from '../../assets/business-registration-certificate.jpg';
import stockShipment from '../../assets/stock-shipment.jpg';
import stockHairAccessories from '../../assets/stock-hair-accessories.jpg';
import stockPurses from '../../assets/stock-purses.jpg';

const InfoShell: React.FC<{
  title: string;
  subtitle: string;
  path: string;
  children: React.ReactNode;
}> = ({ title, subtitle, path, children }) => (
  <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
    <JsonLd
      id="breadcrumb"
      data={breadcrumbJsonLd([
        { name: 'Home', path: '/' },
        { name: title, path },
      ])}
    />
    <CustomerHeader title={title} subtitle={subtitle} breadcrumbs={[{ label: 'Home', href: '/' }, { label: title }]} />
    {children}
  </div>
);

const Card: React.FC<{ icon: React.ReactNode; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
  <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6">
    <h2 className="flex items-center gap-2 text-base font-black text-slate-900 mb-2">
      <span className="text-[#2C6291]">{icon}</span>
      {title}
    </h2>
    <div className="text-sm text-slate-600 leading-relaxed space-y-2">{children}</div>
  </section>
);

const ContactCard: React.FC = () => (
  <Card icon={<MessageSquare className="h-5 w-5" />} title="Questions? Talk to us">
    <ul className="space-y-1.5">
      <li className="flex items-start gap-2">
        <MessageSquare className="h-4 w-4 mt-0.5 text-emerald-600 shrink-0" />
        <a href={CONTACT.whatsappUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-700 hover:underline">
          WhatsApp {CONTACT.whatsappDisplay}
        </a>
      </li>
      <li className="flex items-start gap-2">
        <Mail className="h-4 w-4 mt-0.5 text-[#2C6291] shrink-0" />
        <a href={`mailto:${CONTACT.email}`} className="hover:underline break-all">
          {CONTACT.email}
        </a>
      </li>
      <li className="flex items-start gap-2">
        <Clock className="h-4 w-4 mt-0.5 text-slate-400 shrink-0" />
        <span>{CONTACT.hours}</span>
      </li>
    </ul>
  </Card>
);

/** /shipping — delivery areas, couriers, timing and cost. */
export const ShippingInfoPage: React.FC = () => {
  const freeFrom = formatCurrency(FREE_SHIPPING_THRESHOLD);
  const couriers = DELIVERY.couriers.join(' and ');
  return (
    <InfoShell
      title="Shipping & Delivery"
      subtitle={`Island-wide delivery with ${couriers}, usually in ${DELIVERY.days}.`}
      path="/shipping"
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card icon={<MapPin className="h-5 w-5" />} title="Where we deliver">
          <p>We deliver to all districts of Sri Lanka.</p>
        </Card>
        <Card icon={<Truck className="h-5 w-5" />} title="Couriers">
          <p>Orders are delivered by {couriers}.</p>
        </Card>
        <Card icon={<Clock className="h-5 w-5" />} title="Delivery time">
          <p>Delivery usually takes {DELIVERY.days} after your order is dispatched.</p>
        </Card>
        <Card icon={<CreditCard className="h-5 w-5" />} title="Delivery charges">
          <p>
            <strong className="text-slate-900">Free delivery</strong> on orders of {freeFrom} or more.
          </p>
          <p>For smaller orders, the delivery charge is calculated when your order is dispatched.</p>
        </Card>
      </div>

      <Card icon={<PackageCheck className="h-5 w-5" />} title="When does my order ship?">
        <ol className="list-decimal pl-5 space-y-1">
          <li>Place your order and send your bank transfer slip to us on WhatsApp.</li>
          <li>We verify the payment and confirm your order.</li>
          <li>We pack your order and hand it to the courier.</li>
          <li>You get the courier name and tracking number on your order.</li>
        </ol>
        <p>Please make sure your delivery address and WhatsApp number are correct when you check out.</p>
      </Card>

      <Card icon={<Search className="h-5 w-5" />} title="Tracking your order">
        <p>
          Find your order on the <Link to="/track-order" className="font-semibold text-[#2C6291] hover:underline">Track Order</Link>{' '}
          page with your order number and WhatsApp number, or in{' '}
          <Link to="/orders" className="font-semibold text-[#2C6291] hover:underline">My Orders</Link> if you have an account.
          Once it ships, you will see the courier, tracking number and a tracking link when the courier provides one.
        </p>
      </Card>

      <ContactCard />
    </InfoShell>
  );
};

/** /faq — common questions, with FAQPage structured data for search and AI answers. */
export const FaqPage: React.FC = () => (
  <InfoShell
    title="Frequently Asked Questions"
    subtitle="Ordering, payment, delivery and your account."
    path="/faq"
  >
    <JsonLd
      id="faq"
      data={{
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        url: absoluteUrl('/faq'),
        mainEntity: ALL_FAQS.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: { '@type': 'Answer', text: f.answer },
        })),
      }}
    />

    {FAQ_GROUPS.map((group) => (
      <section key={group.title} className="space-y-2">
        <h2 className="text-sm font-black uppercase tracking-wider text-slate-500 px-1">{group.title}</h2>
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100">
          {group.items.map((item) => (
            <details key={item.question} className="group p-4 sm:px-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-slate-900">
                <h3>{item.question}</h3>
                <span className="text-[#2C6291] text-lg leading-none transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.answer}</p>
            </details>
          ))}
        </div>
      </section>
    ))}

    <p className="text-sm text-slate-600 px-1">
      More about delivery on our{' '}
      <Link to="/shipping" className="font-semibold text-[#2C6291] hover:underline">
        Shipping &amp; Delivery
      </Link>{' '}
      page.
    </p>
    <ContactCard />
  </InfoShell>
);

/** Product lines named on the founder's business card. */
const PRODUCT_LINES = [
  { icon: Gift, title: 'Fancy items', text: 'Gifts, jewellery, hair accessories and decorative pieces.', tint: 'bg-[#EBF2F7] text-[#2C6291]' },
  { icon: PencilRuler, title: 'Stationery', text: 'School and office stationery for shops and families.', tint: 'bg-[#F4F9EC] text-[#6F9128]' },
  { icon: CookingPot, title: 'Kitchen items', text: 'Everyday kitchenware and household essentials.', tint: 'bg-[#EEF6F6] text-[#346566]' },
  { icon: Wrench, title: 'Hardware tools', text: 'Hand tools and hardware for home and trade.', tint: 'bg-amber-50 text-amber-700' },
];

/** Photos of our stock, shown in the "Our stock" gallery. */
const STOCK_PHOTOS = [
  {
    src: stockShipment,
    title: 'New shipment arriving',
    text: 'Imported cartons being unpacked and sorted at our store.',
  },
  {
    src: stockHairAccessories,
    title: 'Hair accessories',
    text: 'Hair clips and claw clips packed in dozens, ready for dispatch.',
  },
  {
    src: stockPurses,
    title: 'Purses & wallets',
    text: 'Ladies’ purses and wallets in stock across many colours.',
  },
];

/** Details printed on the Certificate of Incorporation (Form 2A). */
const COMPANY_REGISTRATION = {
  name: 'Imanya Fancy Goods (Pvt) Ltd',
  number: 'PV 00350277',
  incorporated: '21 December 2025',
  act: 'Companies Act No. 7 of 2007',
  type: 'Private company with limited liability',
};

type LightboxImage = { src: string; alt: string };

/** Full-screen image viewer. Closes on Escape, the close button or a click outside the image. */
const Lightbox: React.FC<{ image: LightboxImage | null; onClose: () => void }> = ({ image, onClose }) => {
  useEffect(() => {
    if (!image) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [image, onClose]);

  if (!image) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={image.alt}
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20"
      >
        <X className="h-6 w-6" />
      </button>
      <img
        src={image.src}
        alt={image.alt}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] max-w-full rounded-xl object-contain shadow-2xl"
      />
    </div>
  );
};

/** People who designed and built this website. */
const DEVELOPERS = [
  { name: 'Dipna Wijesinghe', role: 'Web developer' },
  { name: 'Heshan Menikge', role: 'Web developer' },
];

const initials = (name: string) =>
  name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

const SectionTitle: React.FC<{ eyebrow: string; title: string; text?: string }> = ({ eyebrow, title, text }) => (
  <div className="mb-5 px-1">
    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4C9091]">{eyebrow}</p>
    <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">{title}</h2>
    {text && <p className="mt-2 max-w-2xl text-sm text-slate-600 leading-relaxed">{text}</p>}
  </div>
);

/** /about — who we are, based only on confirmed business facts. */
export const AboutPage: React.FC = () => {
  const couriers = DELIVERY.couriers.join(' and ');
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(CONTACT.address)}`;
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);
  const closeLightbox = React.useCallback(() => setLightbox(null), []);
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-12 sm:space-y-16">
      <Lightbox image={lightbox} onClose={closeLightbox} />
      <JsonLd
        id="breadcrumb"
        data={breadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'About Us', path: '/about' },
        ])}
      />
      <JsonLd
        id="about"
        data={{
          '@context': 'https://schema.org',
          '@type': 'AboutPage',
          url: absoluteUrl('/about'),
          name: 'About Imanya Fancy Goods',
          about: { '@id': `${SITE_URL}/#business` },
        }}
      />

      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1C4263] via-[#2C6291] to-[#4C9091] px-6 py-12 sm:px-12 sm:py-16 text-white shadow-xl">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-[#9AC640]/25 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-white/10 blur-3xl" />

        <nav className="relative flex items-center gap-1.5 text-[11px] font-semibold text-white/70">
          <Link to="/" className="hover:text-white">Home</Link>
          <span>/</span>
          <span className="text-white">About Us</span>
        </nav>

        <div className="relative mt-6 max-w-3xl motion-safe:animate-fade-up">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-[#9AC640]" />
            Importers &amp; distribution wholesalers
          </p>
          <h1 className="mt-5 font-display text-4xl sm:text-5xl lg:text-6xl font-bold leading-[1.05] tracking-tight">
            Imanya Fancy Goods <span className="text-[#C9E59A]">(Pvt) Ltd.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-base sm:text-lg leading-relaxed text-white/85">
            We import and distribute fancy items, stationery, kitchen items and hardware tools, and supply shops and
            customers across Sri Lanka at wholesale and retail prices, from Kandy.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/shop"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#2C6291] shadow-md transition hover:bg-[#F4F9EC]"
            >
              Browse the shop <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href={CONTACT.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-emerald-500 px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-emerald-400"
            >
              <MessageSquare className="h-4 w-4" /> Chat on WhatsApp
            </a>
          </div>
        </div>

        <dl className="relative mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Prices', value: 'Wholesale & retail' },
            { label: 'Delivery', value: 'All districts' },
            { label: 'Delivery time', value: DELIVERY.days },
            { label: 'Free delivery from', value: formatCurrency(FREE_SHIPPING_THRESHOLD) },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-white/65">{stat.label}</dt>
              <dd className="mt-1 text-sm sm:text-base font-bold">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* What we supply */}
      <section>
        <SectionTitle
          eyebrow="What we supply"
          title="Four product lines, one supplier"
          text="Shops order in bulk at wholesale prices, and anyone can buy single items at retail prices."
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PRODUCT_LINES.map(({ icon: Icon, title, text, tint }) => (
            <div
              key={title}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:-translate-y-1 hover:shadow-lg"
            >
              <span className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${tint}`}>
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-base font-black text-slate-900">{title}</h3>
              <p className="mt-1 text-sm text-slate-600 leading-relaxed">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Our stock */}
      <section>
        <SectionTitle
          eyebrow="Our stock"
          title="Real stock, ready to ship"
          text="A look at the goods we import and keep in stock. Tap a photo to see it full size."
        />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-5 md:grid-rows-2">
          {STOCK_PHOTOS.map((photo, index) => (
            <button
              key={photo.title}
              type="button"
              onClick={() => setLightbox({ src: photo.src, alt: photo.title })}
              className={`group relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 text-left shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2C6291] ${
                index === 0 ? 'h-80 md:col-span-2 md:row-span-2 md:h-full' : 'h-64 md:col-span-3'
              }`}
            >
              <img
                src={photo.src}
                alt={`${photo.title}: ${photo.text}`}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/10 to-transparent" />
              <span className="absolute right-3 top-3 rounded-full bg-white/90 p-2 text-slate-700 opacity-0 shadow transition group-hover:opacity-100">
                <ZoomIn className="h-4 w-4" />
              </span>
              <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 text-white">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/70">
                  <Camera className="h-3 w-3" /> In our store
                </p>
                <h3 className="mt-1 text-lg font-bold">{photo.title}</h3>
                <p className="text-sm text-white/85">{photo.text}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Founder */}
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-5">
          <div className="relative md:col-span-2 bg-[#EBF2F7]">
            <img
              src={founderPhoto}
              alt="Mr. Shehan Shafi, founder of Imanya Fancy Goods (Pvt) Ltd."
              loading="lazy"
              className="h-80 w-full object-cover object-top md:h-full"
            />
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1.5 bg-gradient-to-r from-[#2C6291] via-[#4C9091] to-[#9AC640]" />
          </div>
          <div className="md:col-span-3 flex flex-col justify-center p-6 sm:p-10">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4C9091]">Meet the founder</p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">Mr. Shehan Shafi</h2>
            <p className="mt-1 text-sm font-semibold text-[#2C6291]">Founder, Imanya Fancy Goods (Pvt) Ltd.</p>
            <p className="mt-5 text-sm sm:text-base text-slate-600 leading-relaxed">
              Shehan Shafi founded Imanya Fancy Goods as an importer and distribution wholesaler of fancy items,
              stationery, kitchen items and hardware tools. The company imports its stock directly and supplies
              retailers and customers across Sri Lanka.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {PRODUCT_LINES.map(({ title }) => (
                <span
                  key={title}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700"
                >
                  {title}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Business registration */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-10">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <p className="inline-flex items-center gap-2 rounded-full bg-[#F4F9EC] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#6F9128]">
              <BadgeCheck className="h-4 w-4" /> Registered company
            </p>
            <h2 className="mt-3 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Business registration
            </h2>
            <p className="mt-2 max-w-xl text-sm text-slate-600 leading-relaxed">
              {COMPANY_REGISTRATION.name} is incorporated in Sri Lanka as a {COMPANY_REGISTRATION.type.toLowerCase()},
              registered with the Registrar of Companies under the {COMPANY_REGISTRATION.act}.
            </p>
            <dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                { icon: Building2, label: 'Company name', value: COMPANY_REGISTRATION.name },
                { icon: BadgeCheck, label: 'Company number', value: COMPANY_REGISTRATION.number },
                { icon: CalendarCheck, label: 'Date of incorporation', value: COMPANY_REGISTRATION.incorporated },
                { icon: Landmark, label: 'Registered under', value: COMPANY_REGISTRATION.act },
              ].map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#2C6291]" />
                  <div>
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</dt>
                    <dd className="mt-0.5 font-bold text-slate-900">{value}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </div>
          <div className="lg:col-span-2">
            <button
              type="button"
              onClick={() =>
                setLightbox({ src: registrationCertificate, alt: 'Certificate of Incorporation, Imanya Fancy Goods (Pvt) Ltd' })
              }
              className="group relative mx-auto block w-full max-w-xs overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-lg transition hover:-translate-y-1 hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2C6291]"
            >
              <img
                src={registrationCertificate}
                alt="Certificate of Incorporation of Imanya Fancy Goods (Pvt) Ltd, company number PV 00350277"
                loading="lazy"
                className="w-full rounded-xl"
              />
              <span className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-1.5 rounded-b-xl bg-slate-900/75 py-2 text-xs font-bold text-white opacity-90 transition group-hover:opacity-100">
                <ZoomIn className="h-4 w-4" /> View certificate
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Shopping & delivery */}
      <section>
        <SectionTitle eyebrow="Shopping with us" title="Simple ordering, island-wide delivery" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card icon={<ShieldCheck className="h-5 w-5" />} title="How it works">
            <ul className="space-y-2">
              {[
                'Online catalogue with live stock',
                'Order with or without an account',
                'Pay by bank transfer and confirm on WhatsApp',
                'Membership tiers for registered customers',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 mt-0.5 text-[#9AC640] shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card icon={<Truck className="h-5 w-5" />} title="Delivery">
            <p>
              We deliver to every district of Sri Lanka with {couriers}, usually in {DELIVERY.days}. Delivery is free on
              orders of <strong className="text-slate-900">{formatCurrency(FREE_SHIPPING_THRESHOLD)}</strong> or more.
            </p>
            <Link to="/shipping" className="inline-flex items-center gap-1 font-semibold text-[#2C6291] hover:underline">
              Delivery details <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Card>
        </div>
      </section>

      {/* Contact */}
      <section>
        <SectionTitle eyebrow="Get in touch" title="Visit or contact us" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <a
            href={CONTACT.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 transition hover:-translate-y-1 hover:shadow-lg"
          >
            <MessageSquare className="h-6 w-6 text-emerald-600" />
            <p className="mt-3 text-xs font-bold uppercase tracking-wider text-emerald-700">WhatsApp</p>
            <p className="mt-1 font-bold text-slate-900">{CONTACT.whatsappDisplay}</p>
          </a>
          <a
            href={CONTACT.phoneUrl}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:-translate-y-1 hover:shadow-lg"
          >
            <Phone className="h-6 w-6 text-[#2C6291]" />
            <p className="mt-3 text-xs font-bold uppercase tracking-wider text-slate-500">Call us</p>
            <p className="mt-1 font-bold text-slate-900">{CONTACT.phoneDisplay}</p>
          </a>
          <a
            href={`mailto:${CONTACT.email}`}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:-translate-y-1 hover:shadow-lg"
          >
            <Mail className="h-6 w-6 text-[#4C9091]" />
            <p className="mt-3 text-xs font-bold uppercase tracking-wider text-slate-500">Email</p>
            <p className="mt-1 text-sm font-bold text-slate-900 [overflow-wrap:anywhere]">{CONTACT.email}</p>
          </a>
          <a
            href={mapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:-translate-y-1 hover:shadow-lg"
          >
            <MapPin className="h-6 w-6 text-[#6F9128]" />
            <p className="mt-3 text-xs font-bold uppercase tracking-wider text-slate-500">Address</p>
            <p className="mt-1 font-bold text-slate-900">{CONTACT.address}</p>
          </a>
        </div>
        <p className="mt-4 flex items-start gap-2 px-1 text-sm text-slate-600">
          <Clock className="h-4 w-4 mt-0.5 text-slate-400 shrink-0" />
          <span>{CONTACT.hours}</span>
        </p>
      </section>

      {/* Developers */}
      <section className="rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-50 to-[#EBF2F7] p-6 sm:p-10">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-md">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#4C9091]">
              <CodeXml className="h-4 w-4" /> Developed by
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              The team behind this website
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              This online store, its ordering system and its admin tools were designed and built by:
            </p>
          </div>
          <ul className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2 lg:max-w-xl">
            {DEVELOPERS.map((dev) => (
              <li key={dev.name} className="flex items-center gap-4 rounded-2xl border border-white bg-white/80 p-4 shadow-xs backdrop-blur">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#2C6291] to-[#4C9091] text-sm font-black text-white">
                  {initials(dev.name)}
                </span>
                <div>
                  <p className="font-bold text-slate-900">{dev.name}</p>
                  <p className="text-xs text-slate-500">{dev.role}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <p className="text-center text-sm text-slate-600">
        Have a question? See our{' '}
        <Link to="/faq" className="font-semibold text-[#2C6291] hover:underline">
          FAQ
        </Link>{' '}
        or message us on WhatsApp.
      </p>
    </div>
  );
};
