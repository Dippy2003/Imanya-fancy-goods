import type { FC } from 'react';
import { useLocation } from 'react-router-dom';
import { Seo, type SeoProps } from './Seo';
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE } from './siteConfig';

/** Public, indexable pages. Keyed by canonical path. */
const PUBLIC_PAGES: Record<string, SeoProps> = {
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
      'Island-wide delivery across Sri Lanka with Farder Domestic, usually in 2–4 days. Free delivery on orders of Rs. 25,000 or more.',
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

/** Private pages: titled for the browser tab but kept out of search results. */
const PRIVATE_TITLES: Array<[RegExp, string]> = [
  [/^\/admin(\/|$)/, 'Admin'],
  [/^\/login$/, 'Sign In'],
  [/^\/register$/, 'Create an Account'],
  [/^\/forgot-password$/, 'Reset Your Password'],
  [/^\/cart$/, 'Your Cart'],
  [/^\/checkout$/, 'Checkout'],
  [/^\/order-confirmation\//, 'Order Confirmation'],
  [/^\/orders$/, 'My Orders'],
  [/^\/membership$/, 'My Membership'],
  [/^\/profile$/, 'My Profile'],
  [/^\/settings(\/|$)/, 'Settings'],
  [/^\/admin\/settings(\/|$)/, 'Admin Settings'],
  [/^\/customer\/dashboard$/, 'My Account'],
];

/** Routes whose page component renders its own <Seo>. */
const SELF_MANAGED: RegExp[] = [/^\/products\/[^/]+\/?$/, /^\/categories\/[^/]+\/?$/];

/** The storefront also switches tabs with ?tab=..., so map those to their canonical page. */
const TAB_TO_PATH: Record<string, string> = {
  home: '/',
  shop: '/shop',
  categories: '/categories',
  orders: '/orders',
  membership: '/membership',
  profile: '/profile',
};

const resolvePath = (pathname: string, search: string): string => {
  const tab = new URLSearchParams(search).get('tab');
  if (tab && TAB_TO_PATH[tab]) return TAB_TO_PATH[tab];
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
};

/** Applies page-level SEO tags for every route from one place. */
export const RouteSeo: FC = () => {
  const { pathname, search } = useLocation();
  const path = resolvePath(pathname, search);

  // Product and category pages set their own tags from live data.
  if (SELF_MANAGED.some((pattern) => pattern.test(pathname))) return null;

  const publicPage = PUBLIC_PAGES[path];
  if (publicPage) {
    return <Seo {...publicPage} canonicalPath={path} />;
  }

  const privateMatch = PRIVATE_TITLES.find(([pattern]) => pattern.test(path));
  if (privateMatch) {
    return <Seo title={privateMatch[1]} noindex />;
  }

  // Anything else falls through to the 404 page.
  return <Seo title="Page Not Found" noindex />;
};
