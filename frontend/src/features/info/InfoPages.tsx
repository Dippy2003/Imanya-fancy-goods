import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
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
import { useReveal } from '../../hooks/useReveal';
import { JsonLd } from '../../seo/JsonLd';
import { SITE_URL, absoluteUrl } from '../../seo/siteConfig';
import { breadcrumbJsonLd } from '../../seo/structuredData';
import { CONTACT, DELIVERY } from '../../config/store';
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
          <p>The delivery charge is calculated when your order is dispatched.</p>
          <p>We confirm the exact amount with you on WhatsApp.</p>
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
  {
    name: 'Heshan Menikge',
    role: 'Design & development',
    text: 'Designed and built the website: the storefront and product catalogue, the cart and checkout, customer accounts and membership, the order and payment flow, and the admin tools behind them.',
  },
  {
    name: 'Dipna Wijesinghe',
    role: 'Hosting & domain',
    text: 'Set up and maintains the domain name and the hosting for the website, the API and the database, and the deployments that put each update online.',
  },
];

const initials = (name: string) =>
  name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** Fades its children up the first time they scroll into view. */
const Reveal: React.FC<{ children: React.ReactNode; delay?: number; className?: string }> = ({
  children,
  delay = 0,
  className = '',
}) => {
  const { ref, shown } = useReveal<HTMLDivElement>();
  return (
    <div
      ref={ref}
      style={shown ? { transitionDelay: `${delay}ms` } : undefined}
      className={`transition-[opacity,transform] duration-700 ease-out ${
        shown ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6 print:opacity-100 print:translate-y-0'
      } ${className}`}
    >
      {children}
    </div>
  );
};

/** Small grey label above a section, in the editorial style of the page. */
const Eyebrow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-400">{children}</p>
);

/** One large fact with a small caption under it, e.g. "4 — product lines". */
const Figure: React.FC<{ value: string; caption: string }> = ({ value, caption }) => (
  <div className="border-t border-slate-200 pt-5">
    <p className="font-display text-4xl sm:text-5xl font-light tracking-tight text-slate-300">{value}</p>
    <p className="mt-2 text-xs sm:text-sm text-slate-500">{caption}</p>
  </div>
);

/**
 * Every section of the About page uses the same two columns: a numbered label and
 * heading on the left, the content on the right. The repetition is what holds the
 * page together.
 */
const Section: React.FC<{
  index: string;
  eyebrow: string;
  title: React.ReactNode;
  intro?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}> = ({ index, eyebrow, title, intro, action, children }) => (
  <Reveal>
    <section className="border-t border-slate-900/80 py-12 sm:py-14">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
        <header className="lg:col-span-4">
          <p className="flex items-baseline gap-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-400">
            <span className="font-display text-xs font-semibold text-[#9AC640]">{index}</span>
            {eyebrow}
          </p>
          <h2 className="mt-4 font-display text-2xl sm:text-3xl font-light leading-tight tracking-tight text-slate-900">
            {title}
          </h2>
          {intro && <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-600">{intro}</p>}
          {action && <div className="mt-5">{action}</div>}
        </header>
        <div className="lg:col-span-8">{children}</div>
      </div>
    </section>
  </Reveal>
);

/** Text link with an arrow that slides on hover. */
const ArrowLink: React.FC<{ to?: string; href?: string; children: React.ReactNode; className?: string }> = ({
  to,
  href,
  children,
  className = 'text-[#2C6291]',
}) => {
  const content = (
    <>
      {children}
      <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
    </>
  );
  const classes = `group inline-flex items-center gap-2 text-sm font-semibold ${className}`;
  return to ? (
    <Link to={to} className={classes}>
      {content}
    </Link>
  ) : (
    <a href={href} target="_blank" rel="noopener noreferrer" className={classes}>
      {content}
    </a>
  );
};

/** /about — who we are, based only on confirmed business facts. */
export const AboutPage: React.FC = () => {
  const couriers = DELIVERY.couriers.join(' and ');
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(CONTACT.address)}`;
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);
  const closeLightbox = React.useCallback(() => setLightbox(null), []);

  return (
    <div className="bg-white">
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

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Masthead: the statement, a photograph of our own stock, and the key facts */}
        <section className="pt-6 pb-12 sm:pb-14">
          <nav className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
            <Link to="/" className="hover:text-[#2C6291]">Home</Link>
            <span>/</span>
            <span className="text-slate-600">About Us</span>
          </nav>

          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-7 motion-safe:animate-fade-up">
              <Eyebrow>About us</Eyebrow>
              <h1 className="mt-4 font-display text-[2.5rem] sm:text-5xl lg:text-[3.4rem] font-light leading-[1.06] tracking-tight text-slate-900">
                Imported goods for every{' '}
                <span className="relative inline-block text-[#2C6291]">
                  shop in Sri&nbsp;Lanka
                  <span aria-hidden="true" className="absolute -bottom-1 left-0 h-px w-full bg-[#9AC640]" />
                </span>
                .
              </h1>
              <p className="mt-6 max-w-lg text-sm sm:text-base leading-relaxed text-slate-600">
                Imanya Fancy Goods (Pvt) Ltd imports and distributes fancy items, stationery, kitchen items and
                hardware tools from Kandy, at wholesale and retail prices.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-x-8 gap-y-3">
                <ArrowLink to="/shop">Browse the shop</ArrowLink>
                <ArrowLink href={CONTACT.whatsappUrl} className="text-emerald-700">
                  Chat on WhatsApp
                </ArrowLink>
              </div>
            </div>

            <figure className="group lg:col-span-5 motion-safe:animate-fade-up [animation-delay:120ms]">
              <div className="overflow-hidden">
                <img
                  src={stockShipment}
                  alt="Imported cartons being unpacked and sorted at the Imanya Fancy Goods store in Kandy."
                  className="aspect-[4/5] w-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105"
                />
              </div>
              <figcaption className="mt-3 text-xs text-slate-500">
                <span className="font-semibold text-slate-900">Kandy</span> · imported stock, sorted and packed
              </figcaption>
            </figure>
          </div>

          {/* The facts, in one line across the page */}
          <dl className="mt-12 grid grid-cols-2 gap-x-6 gap-y-8 sm:gap-x-10 lg:grid-cols-4">
            {[
              { value: String(PRODUCT_LINES.length), caption: 'product lines, wholesale and retail' },
              { value: DELIVERY.days, caption: 'island-wide delivery' },
              { value: 'Kandy', caption: 'where we import, pack and dispatch' },
              {
                value: COMPANY_REGISTRATION.incorporated.split(' ').pop() as string,
                caption: `registered company ${COMPANY_REGISTRATION.number}`,
              },
            ].map(({ value, caption }) => (
              <div key={caption} className="border-t border-slate-200 pt-5">
                <dt className="font-display text-4xl sm:text-5xl font-light tracking-tight text-slate-300">{value}</dt>
                <dd className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-500">{caption}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* 01 — what we supply */}
        <Section
          index="01"
          eyebrow="What we supply"
          title={
            <>
              Four product lines,
              <br />
              one supplier.
            </>
          }
          intro="Shops order in bulk at wholesale prices, and anyone can buy single items at retail prices."
          action={<ArrowLink to="/shop">See the catalogue</ArrowLink>}
        >
          <ul className="divide-y divide-slate-200 border-y border-slate-200">
            {PRODUCT_LINES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="group flex flex-col gap-1 py-5 sm:flex-row sm:items-baseline sm:gap-8">
                <h3 className="flex items-center gap-3 font-display text-2xl font-light tracking-tight text-slate-900 transition group-hover:text-[#2C6291] sm:w-56 sm:shrink-0">
                  <Icon className="h-5 w-5 text-slate-300 transition group-hover:text-[#9AC640]" />
                  {title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-600">{text}</p>
              </li>
            ))}
          </ul>
        </Section>

        {/* 02 — our stock */}
        <Section
          index="02"
          eyebrow="Our stock"
          title="Real stock, ready to ship."
          intro="Photographs taken at our own store in Kandy, as shipments arrive and orders are packed."
        >
          <div className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-3">
            {STOCK_PHOTOS.map((photo, i) => (
              <Reveal key={photo.title} delay={i * 120}>
                <figure className="group">
                  <div className="overflow-hidden">
                    <img
                      src={photo.src}
                      alt={`${photo.title}: ${photo.text}`}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105"
                    />
                  </div>
                  <figcaption className="mt-3 border-t border-slate-200 pt-3">
                    <p className="text-sm font-semibold text-slate-900">{photo.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">{photo.text}</p>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        </Section>

        {/* 03 — the company: founder and registration together */}
        <Section
          index="03"
          eyebrow="The company"
          title="Who we are, on the record."
          intro="A registered Sri Lankan company, run by its founder from Kandy."
        >
          {/* Founder */}
          <div className="flex flex-col gap-5 border-t border-slate-200 pt-6 sm:flex-row sm:gap-8">
            <img
              src={founderPhoto}
              alt="Mr. Shehan Shafi, founder of Imanya Fancy Goods (Pvt) Ltd."
              loading="lazy"
              className="h-32 w-28 shrink-0 object-cover object-top sm:h-36 sm:w-32"
            />
            <div>
              <h3 className="font-display text-xl sm:text-2xl font-light tracking-tight text-slate-900">
                Mr. Shehan Shafi
              </h3>
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#2C6291]">
                Founder, Imanya Fancy Goods (Pvt) Ltd.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Shehan Shafi founded Imanya Fancy Goods as an importer and distribution wholesaler of fancy items,
                stationery, kitchen items and hardware tools. The company imports its stock directly and supplies
                retailers and customers across Sri Lanka.
              </p>
            </div>
          </div>

          {/* Registration */}
          <div className="mt-10 grid grid-cols-1 gap-8 border-t border-slate-200 pt-6 sm:grid-cols-5">
            <div className="sm:col-span-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-900">
                Business registration
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                {COMPANY_REGISTRATION.name} is incorporated in Sri Lanka as a{' '}
                {COMPANY_REGISTRATION.type.toLowerCase()}, registered with the Registrar of Companies under the{' '}
                {COMPANY_REGISTRATION.act}.
              </p>
              <dl className="mt-6 grid grid-cols-1 gap-x-8 sm:grid-cols-2">
                {[
                  { label: 'Company name', value: COMPANY_REGISTRATION.name },
                  { label: 'Company number', value: COMPANY_REGISTRATION.number },
                  { label: 'Incorporated', value: COMPANY_REGISTRATION.incorporated },
                  { label: 'Registered under', value: COMPANY_REGISTRATION.act },
                ].map(({ label, value }) => (
                  <div key={label} className="border-t border-slate-200 py-3">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">{label}</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={() =>
                  setLightbox({
                    src: registrationCertificate,
                    alt: 'Certificate of Incorporation, Imanya Fancy Goods (Pvt) Ltd',
                  })
                }
                className="group block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2C6291]"
              >
                <img
                  src={registrationCertificate}
                  alt="Certificate of Incorporation of Imanya Fancy Goods (Pvt) Ltd, company number PV 00350277"
                  loading="lazy"
                  className="w-full border border-slate-200 transition group-hover:border-slate-400"
                />
                <span className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[#2C6291]">
                  <ZoomIn className="h-4 w-4" /> View certificate
                </span>
              </button>
            </div>
          </div>
        </Section>

        {/* 04 — shopping with us */}
        <Section
          index="04"
          eyebrow="Shopping with us"
          title={
            <>
              Simple ordering,
              <br />
              island-wide delivery.
            </>
          }
          action={<ArrowLink to="/shipping">Delivery details</ArrowLink>}
        >
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 sm:gap-10">
            <div>
              <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-900">
                <ShieldCheck className="h-4 w-4 text-[#2C6291]" /> How it works
              </h3>
              <ol className="mt-4 border-t border-slate-200">
                {[
                  'Browse the online catalogue with live stock.',
                  'Order with or without an account.',
                  'Pay by bank transfer and confirm on WhatsApp.',
                  'Registered customers move up membership tiers.',
                ].map((item, i) => (
                  <li key={item} className="flex gap-4 border-b border-slate-200 py-3.5 text-sm text-slate-600">
                    <span className="font-display text-sm font-light text-slate-300">0{i + 1}</span>
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div>
              <h3 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-900">
                <Truck className="h-4 w-4 text-[#2C6291]" /> Delivery
              </h3>
              <div className="mt-4 border-t border-slate-200">
                {[
                  { label: 'Where', value: 'Every district of Sri Lanka' },
                  { label: 'Courier', value: couriers },
                  { label: 'Usually takes', value: `${DELIVERY.days} after dispatch` },
                  { label: 'Charge', value: 'Calculated when your order is dispatched' },
                ].map(({ label, value }) => (
                  <div key={label} className="flex gap-4 border-b border-slate-200 py-3.5 text-sm">
                    <span className="w-28 shrink-0 text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                      {label}
                    </span>
                    <span className="leading-relaxed text-slate-600">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Section>

        {/* 05 — contact */}
        <Section
          index="05"
          eyebrow="Get in touch"
          title="Visit or contact us."
          intro={CONTACT.hours}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-10">
            {[
              {
                icon: MessageSquare,
                label: 'WhatsApp',
                value: CONTACT.whatsappDisplay,
                href: CONTACT.whatsappUrl,
                external: true,
                tone: 'text-emerald-600',
              },
              { icon: Phone, label: 'Call us', value: CONTACT.phoneDisplay, href: CONTACT.phoneUrl, tone: 'text-[#2C6291]' },
              { icon: Mail, label: 'Email', value: CONTACT.email, href: `mailto:${CONTACT.email}`, tone: 'text-[#4C9091]' },
              {
                icon: MapPin,
                label: 'Address',
                value: CONTACT.address,
                href: mapUrl,
                external: true,
                tone: 'text-[#6F9128]',
              },
            ].map(({ icon: Icon, label, value, href, external, tone }) => (
              <a
                key={label}
                href={href}
                {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className="group border-t border-slate-200 py-4 transition first:border-t-slate-900/80 sm:[&:nth-child(2)]:border-t-slate-900/80"
              >
                <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                  <Icon className={`h-3.5 w-3.5 ${tone}`} />
                  {label}
                </span>
                <span className="mt-1.5 block text-sm font-semibold text-slate-900 [overflow-wrap:anywhere] group-hover:text-[#2C6291]">
                  {value}
                </span>
              </a>
            ))}
          </div>
        </Section>

        {/* 06 — who built the website */}
        <Section
          index="06"
          eyebrow="Developed by"
          title="The team behind this website."
          intro="Built from scratch for Imanya Fancy Goods: a React storefront, a Go API and a PostgreSQL database, with live stock, guest and member checkout, WhatsApp order confirmation and an admin dashboard."
        >
          <ul className="grid grid-cols-1 gap-x-10 sm:grid-cols-2">
            {DEVELOPERS.map((dev) => (
              <li key={dev.name} className="border-t border-slate-900/80 pt-4">
                <span className="font-display text-xs font-semibold tracking-[0.1em] text-slate-300">
                  {initials(dev.name)}
                </span>
                <p className="mt-2 text-base font-semibold text-slate-900">{dev.name}</p>
                <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#2C6291]">
                  {dev.role}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{dev.text}</p>
              </li>
            ))}
          </ul>
        </Section>

        <p className="border-t border-slate-200 py-10 text-center text-sm text-slate-500">
          Have a question? See our{' '}
          <Link to="/faq" className="font-semibold text-[#2C6291] hover:underline">
            FAQ
          </Link>{' '}
          or message us on WhatsApp.
        </p>
      </div>
    </div>
  );
};
