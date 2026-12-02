import React from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  CreditCard,
  Mail,
  MapPin,
  MessageSquare,
  PackageCheck,
  Search,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
import { CustomerHeader } from '../customer/components/CustomerHeader';
import { JsonLd } from '../../seo/JsonLd';
import { SITE_URL, absoluteUrl } from '../../seo/siteConfig';
import { breadcrumbJsonLd } from '../../seo/structuredData';
import { CONTACT, DELIVERY, FREE_SHIPPING_THRESHOLD } from '../../config/store';
import { formatCurrency } from '../../utils/formatters';
import { ALL_FAQS, FAQ_GROUPS } from './faqContent';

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

/** /about — who we are, based only on confirmed business facts. */
export const AboutPage: React.FC = () => {
  const couriers = DELIVERY.couriers.join(' and ');
  return (
    <InfoShell
      title="About Imanya Fancy Goods"
      subtitle="Importer and distributor of fancy goods in Pettah, Colombo."
      path="/about"
    >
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

      <Card icon={<Store className="h-5 w-5" />} title="Who we are">
        <p>
          Imanya Fancy Goods imports fancy goods and supplies them to shops and customers across Sri Lanka, at wholesale and
          retail prices. We are based in Pettah, Colombo 11.
        </p>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card icon={<ShieldCheck className="h-5 w-5" />} title="Shopping with us">
          <ul className="list-disc pl-5 space-y-1">
            <li>Online catalogue with live stock</li>
            <li>Order with or without an account</li>
            <li>Pay by bank transfer and confirm on WhatsApp</li>
            <li>Membership tiers for registered customers</li>
          </ul>
        </Card>
        <Card icon={<Truck className="h-5 w-5" />} title="Delivery">
          <p>
            Island-wide delivery with {couriers}, usually in {DELIVERY.days}. Free on orders of{' '}
            {formatCurrency(FREE_SHIPPING_THRESHOLD)} or more.{' '}
            <Link to="/shipping" className="font-semibold text-[#2C6291] hover:underline">
              Delivery details
            </Link>
          </p>
        </Card>
      </div>

      <Card icon={<MapPin className="h-5 w-5" />} title="Visit or contact us">
        <ul className="space-y-1.5">
          <li className="flex items-start gap-2">
            <MapPin className="h-4 w-4 mt-0.5 text-[#2C6291] shrink-0" />
            <span>{CONTACT.address}</span>
          </li>
          <li className="flex items-start gap-2">
            <Clock className="h-4 w-4 mt-0.5 text-slate-400 shrink-0" />
            <span>{CONTACT.hours}</span>
          </li>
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
        </ul>
      </Card>

      <p className="text-sm text-slate-600 px-1">
        Have a question? See our{' '}
        <Link to="/faq" className="font-semibold text-[#2C6291] hover:underline">
          FAQ
        </Link>
        .
      </p>
    </InfoShell>
  );
};
