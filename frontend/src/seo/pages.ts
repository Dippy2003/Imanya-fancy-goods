import { DEFAULT_DESCRIPTION, DEFAULT_TITLE } from './siteConfig';

/** Title and description of a public page. Shared by the app (RouteSeo) and the build-time pre-renderer. */
export interface PageMeta {
  title: string;
  description: string;
}

/** Public, indexable pages. Keyed by canonical path. */
export const PUBLIC_PAGES: Record<string, PageMeta> = {
  '/': {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
  '/shop': {
    title: 'Shop Imported Fancy Goods at Wholesale Prices',
    description:
      'Browse imported fancy goods with live stock, bulk pricing and minimum order quantities. Add to cart, check out as a guest, and confirm your order on WhatsApp.',
  },
  '/categories': {
    title: 'Product Categories',
    description:
      'Explore every fancy goods category from Imanya Fancy Goods, an importer and distributor in Kandy, supplying retailers across Sri Lanka.',
  },
  '/faq': {
    title: 'Frequently Asked Questions',
    description:
      'How to order, pay by bank transfer, get island-wide delivery with Farder Domestic, and track your order with Imanya Fancy Goods.',
  },
  '/shipping': {
    title: 'Shipping & Delivery',
    description:
      'Island-wide delivery across Sri Lanka with Farder Domestic, usually in 2–4 days. Delivery charges are calculated at dispatch.',
  },
  '/about': {
    title: 'About Us',
    description:
      'Imanya Fancy Goods (Pvt) Ltd, founded by Shehan Shafi, imports and distributes fancy items, stationery, kitchen items and hardware tools across Sri Lanka at wholesale and retail prices. Based in Kandy.',
  },
  '/track-order': {
    title: 'Track Your Order',
    description: 'Check the status of your Imanya Fancy Goods order using your order number and phone number.',
  },
};
