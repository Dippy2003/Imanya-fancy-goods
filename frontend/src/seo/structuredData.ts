import { Category, Product } from '../types';
import { SITE_NAME, SITE_URL, absoluteUrl } from './siteConfig';
import { ALL_FAQS } from '../features/info/faqContent';

const truncate = (text: string, max: number): string => {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`;
};

export const effectivePrice = (p: Product): number =>
  p.is_discount_active && p.discounted_price !== undefined && p.discounted_price > 0
    ? p.discounted_price
    : p.selling_price;

const formatLkr = (value: number): string =>
  `Rs. ${new Intl.NumberFormat('en-LK', { maximumFractionDigits: 0 }).format(Math.round(value || 0))}`;

/** ~155 character meta description for a product page. */
export const metaDescription = (p: Product): string => {
  if (p.description && p.description.trim().length >= 60) {
    return truncate(p.description, 155);
  }
  const minQty = Math.max(1, p.min_order_quantity || 1);
  const parts = [
    `${p.name} in ${p.category_name}`,
    `${formatLkr(effectivePrice(p))} per ${p.unit_of_measure.toLowerCase()}`,
    minQty > 1 ? `minimum order ${minQty}` : null,
    p.in_stock ? 'in stock' : 'currently out of stock',
  ].filter(Boolean);
  return truncate(`${parts.join(', ')}. Wholesale & retail from ${SITE_NAME}, Kandy.`, 155);
};

export const categoryMetaDescription = (c: Category): string =>
  c.description && c.description.trim().length >= 60
    ? truncate(c.description, 155)
    : truncate(
        `Shop ${c.name} from ${SITE_NAME}: imported fancy goods at wholesale and retail prices, with live stock and WhatsApp ordering across Sri Lanka.`,
        155
      );

/** schema.org Product with a single Offer, for Google rich results and AI answer engines. */
export const productJsonLd = (p: Product): Record<string, unknown> => {
  const url = absoluteUrl(`/products/${p.slug}`);
  const images = (p.images || []).map((img) => absoluteUrl(img.image_url)).filter(Boolean);
  const minQty = Math.max(1, p.min_order_quantity || 1);

  const offer: Record<string, unknown> = {
    '@type': 'Offer',
    url,
    priceCurrency: 'LKR',
    price: effectivePrice(p).toFixed(2),
    availability: p.in_stock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    itemCondition: 'https://schema.org/NewCondition',
    seller: { '@id': `${SITE_URL}/#business` },
  };
  if (minQty > 1) {
    offer.eligibleQuantity = { '@type': 'QuantitativeValue', minValue: minQty, unitText: p.unit_of_measure };
  }
  if (p.is_discount_active && p.discount_end_date) {
    offer.priceValidUntil = p.discount_end_date.slice(0, 10);
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${url}#product`,
    name: p.name,
    sku: p.sku,
    url,
    category: p.category_name,
    ...(p.description ? { description: truncate(p.description, 5000) } : {}),
    ...(images.length ? { image: images } : {}),
    offers: offer,
  };
};

/** schema.org BreadcrumbList from ordered (name, path) pairs. */
export const breadcrumbJsonLd = (items: Array<{ name: string; path: string }>): Record<string, unknown> | null =>
  items.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: items.map((item, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: item.name,
          item: absoluteUrl(item.path),
        })),
      }
    : null;

/** schema.org CollectionPage + ItemList for a category listing. */
export const categoryJsonLd = (c: Category, products: Product[]): Record<string, unknown> => ({
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: c.name,
  url: absoluteUrl(`/categories/${c.slug}`),
  ...(c.description ? { description: c.description } : {}),
  isPartOf: { '@id': `${SITE_URL}/#website` },
  mainEntity: {
    '@type': 'ItemList',
    numberOfItems: products.length,
    itemListElement: products.map((p, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      url: absoluteUrl(`/products/${p.slug}`),
      name: p.name,
    })),
  },
});

/** schema.org FAQPage for /faq: lets search and AI answer engines quote our answers directly. */
export const faqJsonLd = (): Record<string, unknown> => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  url: absoluteUrl('/faq'),
  mainEntity: ALL_FAQS.map((f) => ({
    '@type': 'Question',
    name: f.question,
    acceptedAnswer: { '@type': 'Answer', text: f.answer },
  })),
});

/** schema.org AboutPage for /about, pointing at the business in index.html. */
export const aboutJsonLd = (): Record<string, unknown> => ({
  '@context': 'https://schema.org',
  '@type': 'AboutPage',
  url: absoluteUrl('/about'),
  name: 'About Imanya Fancy Goods',
  about: { '@id': `${SITE_URL}/#business` },
});

/** Photo file names ("Y025.jpg") say nothing to search engines or screen readers; use the product name. */
export const imageAlt = (p: Pick<Product, 'name'>, alt?: string): string =>
  alt && !/^[\w\s.-]+\.(jpe?g|png|webp|gif|avif)$/i.test(alt.trim()) ? alt : p.name;
