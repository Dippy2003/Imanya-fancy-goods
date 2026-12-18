import type { FC } from 'react';
import { useLocation } from 'react-router-dom';
import { Seo } from './Seo';
import { PUBLIC_PAGES } from './pages';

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
