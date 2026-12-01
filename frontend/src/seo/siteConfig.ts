// Central SEO settings. Keep these in sync with the static tags in index.html.

/** Public origin of the storefront, e.g. https://www.example.lk (no trailing slash). */
export const SITE_URL: string = (
  import.meta.env.VITE_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '')
).replace(/\/+$/, '');

export const SITE_NAME = 'Imanya Fancy Goods';

export const DEFAULT_TITLE = 'Imanya Fancy Goods | Wholesale & Retail Fancy Goods in Sri Lanka';

export const DEFAULT_DESCRIPTION =
  'Imported fancy goods at wholesale and retail prices in Sri Lanka. Browse the catalogue, order in bulk, and confirm orders on WhatsApp with Imanya Fancy Goods, Pettah, Colombo.';

/** Default share image (served from /public). */
export const DEFAULT_IMAGE_PATH = '/logo.jpg';

export const LOCALE = 'en_LK';

/** Turns a site-relative path into an absolute URL. */
export const absoluteUrl = (pathOrUrl: string): string => {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${SITE_URL}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
};
