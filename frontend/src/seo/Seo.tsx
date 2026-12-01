import { useEffect, type FC } from 'react';
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_IMAGE_PATH,
  DEFAULT_TITLE,
  SITE_NAME,
  absoluteUrl,
} from './siteConfig';

export interface SeoProps {
  /** Page title. The site name is appended unless it is already included. */
  title?: string;
  description?: string;
  /** Site-relative path (e.g. "/shop") or absolute URL used for rel=canonical and og:url. */
  canonicalPath?: string;
  /** Share image path or URL. */
  image?: string;
  /** Keep the page out of search results (cart, checkout, account, admin, 404). */
  noindex?: boolean;
  /** Open Graph type, e.g. "website" or "product". */
  type?: string;
}

const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
};

const upsertCanonical = (href: string | null) => {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!href) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
};

export const buildTitle = (title?: string): string => {
  if (!title) return DEFAULT_TITLE;
  return title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;
};

/**
 * Sets the document title and SEO meta tags for the current page.
 * Renders nothing; tags are written straight into <head>.
 */
export const Seo: FC<SeoProps> = ({
  title,
  description = DEFAULT_DESCRIPTION,
  canonicalPath,
  image = DEFAULT_IMAGE_PATH,
  noindex = false,
  type = 'website',
}) => {
  useEffect(() => {
    const fullTitle = buildTitle(title);
    const canonical = !noindex && canonicalPath ? absoluteUrl(canonicalPath) : null;
    const imageUrl = absoluteUrl(image);

    document.title = fullTitle;
    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large');
    upsertCanonical(canonical);

    upsertMeta('property', 'og:title', fullTitle);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:type', type);
    upsertMeta('property', 'og:image', imageUrl);
    if (canonical) upsertMeta('property', 'og:url', canonical);

    upsertMeta('name', 'twitter:title', fullTitle);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', imageUrl);
  }, [title, description, canonicalPath, image, noindex, type]);

  return null;
};
