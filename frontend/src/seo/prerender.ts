/**
 * Build-time pre-rendering for search engines and AI answer engines.
 *
 * The live site is a single-page app on Vercel, so without this every URL returns the same
 * empty index.html: crawlers that do not run JavaScript (most AI crawlers) see no products.
 * scripts/prerender.mjs calls buildPrerenderedSite() after `vite build` with the live
 * catalogue, and writes one real HTML file per public page (titles, descriptions, structured
 * data and readable content), plus llms.txt, llms-full.txt and sitemap.xml.
 *
 * React replaces the pre-rendered content as soon as the app starts, so visitors see the
 * normal app. This module must not import React components: the script loads it outside the
 * browser.
 */
import type { Category, Product } from '../types';
import { CONTACT, DELIVERY } from '../config/store';
import { FAQ_GROUPS } from '../features/info/faqContent';
import { PUBLIC_PAGES, type PageMeta } from './pages';
import { DEFAULT_IMAGE_PATH, SITE_NAME } from './siteConfig';
import {
  aboutJsonLd,
  breadcrumbJsonLd,
  categoryJsonLd,
  effectivePrice,
  faqJsonLd,
  imageAlt,
  categoryMetaDescription,
  metaDescription,
  productJsonLd,
} from './structuredData';

export interface PrerenderInput {
  /** The built dist/index.html. */
  template: string;
  /** Public origin, e.g. https://www.imanyafancygoods.lk (no trailing slash). */
  siteUrl: string;
  /** Active categories. Empty when the catalogue could not be loaded. */
  categories: Category[];
  /** Every public product. Empty when the catalogue could not be loaded. */
  products: Product[];
  /** Date the snapshot was taken, YYYY-MM-DD. */
  date: string;
}

export interface PrerenderedFile {
  /** Path inside dist/, e.g. "products/hair-clip-large-y025.html". */
  file: string;
  content: string;
}

const SEO_START = '<!-- seo:page:start -->';
const SEO_END = '<!-- seo:page:end -->';
const ROOT = '<div id="root"></div>';

// ---------------------------------------------------------------- text helpers

export const escapeHtml = (text: string): string =>
  String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** JSON for a <script> block: "<" is escaped so the data can never close the tag. */
const scriptJson = (data: unknown): string => JSON.stringify(data).replace(/</g, '\\u003c');

const lkr = (value: number): string =>
  `Rs. ${new Intl.NumberFormat('en-LK', { maximumFractionDigits: 0 }).format(Math.round(value || 0))}`;

const unit = (p: Product): string => (p.unit_of_measure || 'unit').toLowerCase();

const minQty = (p: Product): number => Math.max(1, p.min_order_quantity || 1);

const fullTitle = (title: string): string => (title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`);


const priceText = (p: Product): string => {
  const price = effectivePrice(p);
  const was = p.is_discount_active && price < p.selling_price ? ` (was ${lkr(p.selling_price)})` : '';
  return `${lkr(price)} per ${unit(p)}${was}`;
};

const primaryImage = (p: Product) => p.images?.find((img) => img.is_primary) || p.images?.[0];

// ---------------------------------------------------------------- page shell

interface PageParts {
  path: string;
  meta: PageMeta;
  /** Absolute or site-relative share image. Defaults to the logo. */
  image?: string;
  imageAlt?: string;
  type?: string;
  jsonLd: Array<[id: string, data: Record<string, unknown> | null]>;
  body: string;
  /** Extra tags for <head>. */
  head?: string;
}

const absolute = (siteUrl: string, pathOrUrl: string): string =>
  /^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : `${siteUrl}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;

const headTags = (siteUrl: string, page: PageParts): string => {
  const title = escapeHtml(fullTitle(page.meta.title));
  const description = escapeHtml(page.meta.description);
  const url = escapeHtml(absolute(siteUrl, page.path));
  const isLogo = !page.image;
  const image = escapeHtml(absolute(siteUrl, page.image || DEFAULT_IMAGE_PATH));
  const alt = escapeHtml(page.imageAlt || `${SITE_NAME} logo`);
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta name="robots" content="index, follow, max-image-preview:large" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:type" content="${page.type || 'website'}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:image" content="${image}" />`,
    ...(isLogo ? ['<meta property="og:image:width" content="640" />', '<meta property="og:image:height" content="640" />'] : []),
    `<meta property="og:image:alt" content="${alt}" />`,
    `<meta name="twitter:card" content="${isLogo ? 'summary' : 'summary_large_image'}" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${image}" />`,
  ]
    .map((line) => `    ${line}`)
    .join('\n');
};

const nav = `<header class="border-b border-slate-200 bg-white">
  <div class="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2">
    <a href="/" class="text-lg font-extrabold text-[#2C6291]">${SITE_NAME}</a>
    <nav aria-label="Main" class="flex flex-wrap gap-4 text-sm font-semibold text-slate-600">
      <a href="/shop">Shop</a><a href="/categories">Categories</a><a href="/faq">FAQ</a><a href="/shipping">Shipping</a><a href="/about">About Us</a>
    </nav>
  </div>
</header>`;

const footer = `<footer class="border-t border-slate-200 bg-white">
  <div class="max-w-6xl mx-auto px-4 py-6 text-sm text-slate-600 space-y-1">
    <p class="font-bold text-slate-800">${SITE_NAME}</p>
    <p>${escapeHtml(CONTACT.address)}</p>
    <p>WhatsApp: <a href="${CONTACT.whatsappUrl}">${escapeHtml(CONTACT.whatsappDisplay)}</a> · Phone: <a href="${CONTACT.phoneUrl}">${escapeHtml(CONTACT.phoneDisplay)}</a> · Email: <a href="mailto:${CONTACT.email}">${escapeHtml(CONTACT.email)}</a></p>
    <p>Open ${escapeHtml(CONTACT.hours)}</p>
  </div>
</footer>`;

const breadcrumbs = (items: Array<{ name: string; path: string }>): string =>
  `<nav aria-label="Breadcrumb" class="text-xs font-semibold text-slate-500">${items
    .map((c, i) =>
      i === items.length - 1
        ? `<span aria-current="page">${escapeHtml(c.name)}</span>`
        : `<a href="${escapeHtml(c.path)}" class="hover:underline">${escapeHtml(c.name)}</a> / `
    )
    .join('')}</nav>`;

/** Fills the template's SEO block, adds structured data and puts the content inside #root. */
const renderPage = (template: string, siteUrl: string, page: PageParts): string => {
  const start = template.indexOf(SEO_START);
  const end = template.indexOf(SEO_END);
  if (start < 0 || end < start || !template.includes(ROOT)) {
    throw new Error('index.html is missing the seo:page markers or <div id="root"></div>');
  }
  const scripts = page.jsonLd
    .filter((entry): entry is [string, Record<string, unknown>] => Boolean(entry[1]))
    .map(([id, data]) => `    <script type="application/ld+json" id="jsonld-${id}">${scriptJson(data)}</script>`)
    .join('\n');
  const extraHead = [scripts, page.head].filter(Boolean).join('\n');

  const html =
    template.slice(0, start + SEO_START.length) +
    '\n' +
    headTags(siteUrl, page) +
    '\n    ' +
    template.slice(end);

  return html
    .replace('</head>', `${extraHead}\n  </head>`)
    .replace(
      ROOT,
      `<div id="root"><div id="prerender" class="min-h-screen bg-slate-50 text-slate-800">\n${nav}\n<main class="max-w-6xl mx-auto px-4 py-6 space-y-5">\n${page.body}\n</main>\n${footer}\n</div></div>`
    );
};

// ---------------------------------------------------------------- content blocks

const productLine = (p: Product): string =>
  `<li><a href="/products/${escapeHtml(p.slug)}" class="font-semibold text-[#2C6291] hover:underline">${escapeHtml(p.name)}</a> <span class="text-slate-500">· SKU ${escapeHtml(p.sku)} · ${escapeHtml(priceText(p))}${minQty(p) > 1 ? ` · min. order ${minQty(p)}` : ''}${p.in_stock ? '' : ' · out of stock'}</span></li>`;

const productList = (products: Product[]): string =>
  products.length ? `<ul class="space-y-1 text-sm">\n${products.map(productLine).join('\n')}\n</ul>` : '<p>No products in this category right now.</p>';

const howToOrder = `<section class="space-y-1 text-sm">
  <h2 class="text-base font-bold">How to order</h2>
  <p>Add products to your cart and check out, as a guest or with a free account. Pay by bank transfer and send the payment slip with your order number on WhatsApp (${escapeHtml(CONTACT.whatsappDisplay)}). We deliver ${escapeHtml(DELIVERY.area.toLowerCase())} with ${escapeHtml(DELIVERY.couriers.join(' and '))}, usually in ${escapeHtml(DELIVERY.days)}.</p>
</section>`;

const count = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

const byCategory = (categories: Category[], products: Product[]) =>
  categories
    .map((c) => ({ category: c, products: products.filter((p) => p.category_slug === c.slug) }))
    .filter((g) => g.products.length > 0);

// ---------------------------------------------------------------- pages

const productPage = (p: Product, all: Product[]): PageParts => {
  const path = `/products/${p.slug}`;
  const categoryPath = p.category_slug ? `/categories/${p.category_slug}` : '/shop';
  const crumbs = [
    { name: 'Home', path: '/' },
    { name: 'Shop', path: '/shop' },
    { name: p.category_name, path: categoryPath },
    { name: p.name, path },
  ];
  const img = primaryImage(p);
  const related = all.filter((o) => o.category_slug === p.category_slug && o.id !== p.id).slice(0, 8);
  const facts = [
    `<li><strong>Price:</strong> ${escapeHtml(priceText(p))}</li>`,
    minQty(p) > 1 ? `<li><strong>Minimum order:</strong> ${minQty(p)} ${escapeHtml(unit(p))}s</li>` : '',
    `<li><strong>Availability:</strong> ${p.in_stock ? 'In stock' : 'Out of stock'}</li>`,
    `<li><strong>SKU:</strong> ${escapeHtml(p.sku)}</li>`,
    `<li><strong>Category:</strong> <a href="${escapeHtml(categoryPath)}" class="text-[#2C6291] hover:underline">${escapeHtml(p.category_name)}</a></li>`,
  ].filter(Boolean);

  return {
    path,
    meta: { title: `${p.name} – ${p.category_name}`, description: metaDescription(p) },
    image: img?.image_url,
    imageAlt: img ? imageAlt(p, img.alt_text) : undefined,
    type: 'product',
    jsonLd: [
      ['product', productJsonLd(p)],
      ['breadcrumb', breadcrumbJsonLd(crumbs)],
    ],
    // The product page starts from this data instead of waiting for the API (see ProductPage.tsx).
    head: `    <script type="application/json" id="prerender-product">${scriptJson(p)}</script>`,
    body: [
      breadcrumbs(crumbs),
      `<article class="grid gap-6 md:grid-cols-2">`,
      img
        ? `<img src="${escapeHtml(img.image_url)}" alt="${escapeHtml(imageAlt(p, img.alt_text))}" class="w-full max-w-md rounded-xl border border-slate-200 bg-white" />`
        : '',
      `<div class="space-y-3">`,
      `<h1 class="text-2xl font-extrabold">${escapeHtml(p.name)}</h1>`,
      `<ul class="space-y-1 text-sm">${facts.join('')}</ul>`,
      p.description ? `<p class="text-sm leading-relaxed">${escapeHtml(p.description)}</p>` : '',
      `</div>`,
      `</article>`,
      howToOrder,
      related.length
        ? `<section class="space-y-2"><h2 class="text-base font-bold">More in ${escapeHtml(p.category_name)}</h2>${productList(related)}</section>`
        : '',
    ]
      .filter(Boolean)
      .join('\n'),
  };
};

const categoryPage = (c: Category, products: Product[]): PageParts => {
  const path = `/categories/${c.slug}`;
  const crumbs = [
    { name: 'Home', path: '/' },
    { name: 'Categories', path: '/categories' },
    { name: c.name, path },
  ];
  return {
    path,
    meta: { title: `${c.name} – Wholesale & Retail`, description: categoryMetaDescription(c) },
    jsonLd: [
      ['category', categoryJsonLd(c, products)],
      ['breadcrumb', breadcrumbJsonLd(crumbs)],
    ],
    body: [
      breadcrumbs(crumbs),
      `<h1 class="text-2xl font-extrabold">${escapeHtml(c.name)}</h1>`,
      `<p class="text-sm">${escapeHtml(c.description || categoryMetaDescription(c))}</p>`,
      `<p class="text-sm text-slate-500">${count(products.length, 'product')}. Prices in Sri Lankan Rupees.</p>`,
      productList(products),
      howToOrder,
    ].join('\n'),
  };
};

const faqBody = (): string =>
  FAQ_GROUPS.map(
    (group) =>
      `<section class="space-y-2"><h2 class="text-base font-bold">${escapeHtml(group.title)}</h2>${group.items
        .map((f) => `<h3 class="font-semibold">${escapeHtml(f.question)}</h3><p class="text-sm">${escapeHtml(f.answer)}</p>`)
        .join('')}</section>`
  ).join('\n');

const categoryLinks = (groups: ReturnType<typeof byCategory>): string =>
  `<ul class="grid gap-1 text-sm sm:grid-cols-2">${groups
    .map(
      (g) =>
        `<li><a href="/categories/${escapeHtml(g.category.slug)}" class="font-semibold text-[#2C6291] hover:underline">${escapeHtml(g.category.name)}</a> <span class="text-slate-500">(${count(g.products.length, 'product')}, from ${lkr(Math.min(...g.products.map(effectivePrice)))})</span></li>`
    )
    .join('')}</ul>`;

const staticPage = (path: string, body: string, jsonLd: PageParts['jsonLd'] = []): PageParts => {
  const meta = PUBLIC_PAGES[path];
  const crumbs = path === '/' ? [] : [{ name: 'Home', path: '/' }, { name: meta.title, path }];
  return {
    path,
    meta,
    jsonLd: crumbs.length ? [['breadcrumb', breadcrumbJsonLd(crumbs)], ...jsonLd] : jsonLd,
    body: (crumbs.length ? breadcrumbs(crumbs) + '\n' : '') + body,
  };
};

// ---------------------------------------------------------------- llms.txt and sitemap

const llmsFacts = (input: PrerenderInput): string[] => [
  `- Business: ${SITE_NAME}, an importer and distributor of fancy goods (fancy items, hair accessories, stationery, toys, kitchen items, tools and more).`,
  `- Location: ${CONTACT.address}. Sells across Sri Lanka, wholesale and retail.`,
  `- Contact: WhatsApp ${CONTACT.whatsappDisplay}, phone ${CONTACT.phoneDisplay}, email ${CONTACT.email}.`,
  `- Opening hours: ${CONTACT.hours}.`,
  `- Ordering: add products to the cart on ${input.siteUrl}/shop and check out (guest checkout allowed). Many products have a minimum order quantity.`,
  `- Payment: bank transfer; send the payment slip with the order number on WhatsApp. The order is packed once payment is verified.`,
  `- Delivery: ${DELIVERY.area}, with ${DELIVERY.couriers.join(' and ')}, usually ${DELIVERY.days}. The delivery charge is calculated at dispatch.`,
  `- Prices are in Sri Lankan Rupees (LKR).`,
];

const llmsTxt = (input: PrerenderInput, groups: ReturnType<typeof byCategory>): string => {
  const { siteUrl, products, date } = input;
  const pages: Array<[string, string]> = [
    ['/shop', 'Shop'],
    ['/categories', 'Categories'],
    ['/faq', 'Frequently asked questions'],
    ['/shipping', 'Shipping & delivery'],
    ['/about', 'About us'],
  ];
  return [
    `# ${SITE_NAME}`,
    '',
    `> Importer and distributor of fancy goods in Kandy, Sri Lanka, selling at wholesale and retail prices island-wide. Customers order online, pay by bank transfer and confirm on WhatsApp.`,
    '',
    ...llmsFacts(input),
    products.length ? `- Catalogue: ${products.length} products in ${groups.length} categories (snapshot of ${date}).` : '',
    '',
    '## Pages',
    '',
    ...pages.map(([path, name]) => `- [${name}](${siteUrl}${path}): ${PUBLIC_PAGES[path].description}`),
    '',
    ...(groups.length
      ? [
          '## Categories',
          '',
          ...groups.map(
            (g) =>
              `- [${g.category.name}](${siteUrl}/categories/${g.category.slug}): ${count(g.products.length, 'product')}, from ${lkr(Math.min(...g.products.map(effectivePrice)))}`
          ),
          '',
        ]
      : []),
    '## Optional',
    '',
    ...(products.length ? [`- [Full product list with prices](${siteUrl}/llms-full.txt): every product with SKU, price, minimum order and link`] : []),
    `- [Sitemap](${siteUrl}/sitemap.xml)`,
    '',
  ]
    .filter((line, i, all) => !(line === '' && all[i - 1] === ''))
    .join('\n');
};

const llmsFullTxt = (input: PrerenderInput, groups: ReturnType<typeof byCategory>): string => {
  const { siteUrl, products, date } = input;
  const line = (p: Product): string => {
    const parts = [`SKU ${p.sku}`, priceText(p), minQty(p) > 1 ? `minimum order ${minQty(p)}` : '', p.in_stock ? 'in stock' : 'out of stock'];
    const desc = p.description ? `: ${p.description.replace(/\s+/g, ' ').trim()}` : '';
    return `- [${p.name}](${siteUrl}/products/${p.slug}) (${parts.filter(Boolean).join(', ')})${desc}`;
  };
  return [
    `# ${SITE_NAME}: full product list`,
    '',
    `> All ${products.length} products with prices in Sri Lankan Rupees, as of ${date}. Prices and stock change; the product page always has the current price.`,
    '',
    ...llmsFacts(input),
    '',
    ...groups.flatMap((g) => [`## ${g.category.name}`, '', ...g.products.map(line), '']),
  ].join('\n');
};

const sitemapXml = (input: PrerenderInput): string => {
  const { siteUrl, categories, products } = input;
  const esc = escapeHtml;
  const url = (path: string, changefreq: string, priority: string, extra = '') =>
    `  <url>\n    <loc>${esc(siteUrl + path)}</loc>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>${extra}\n  </url>`;
  const pages: Array<[string, string, string]> = [
    ['/', 'daily', '1.0'],
    ['/shop', 'daily', '0.9'],
    ['/categories', 'weekly', '0.7'],
    ['/faq', 'monthly', '0.6'],
    ['/shipping', 'monthly', '0.6'],
    ['/about', 'monthly', '0.5'],
    ['/track-order', 'monthly', '0.3'],
  ];
  const entries = [
    ...pages.map(([p, f, pr]) => url(p, f, pr)),
    ...categories.map((c) => url(`/categories/${c.slug}`, 'weekly', '0.7')),
    ...products.map((p) => {
      const img = primaryImage(p);
      const image = img
        ? `\n    <image:image>\n      <image:loc>${esc(img.image_url)}</image:loc>\n      <image:title>${esc(p.name)}</image:title>\n    </image:image>`
        : '';
      return url(`/products/${p.slug}`, 'weekly', '0.8', image);
    }),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries.join('\n')}\n</urlset>\n`;
};

// ---------------------------------------------------------------- entry point

/** Slugs become file names, so only plain URL slugs are pre-rendered (no "/", "..", etc.). */
export const isSafeSlug = (slug: string | undefined): slug is string => !!slug && /^[a-z0-9][a-z0-9_-]*$/i.test(slug);

export const buildPrerenderedSite = (raw: PrerenderInput): PrerenderedFile[] => {
  const input: PrerenderInput = {
    ...raw,
    categories: raw.categories.filter((c) => isSafeSlug(c.slug)),
    products: raw.products.filter((p) => isSafeSlug(p.slug)),
  };
  const { template, siteUrl, categories, products } = input;
  const hasCatalogue = products.length > 0 && categories.length > 0;
  const groups = byCategory(categories, products);
  const page = (file: string, parts: PageParts): PrerenderedFile => ({ file, content: renderPage(template, siteUrl, parts) });

  const home = staticPage(
    '/',
    [
      `<h1 class="text-2xl font-extrabold">${SITE_NAME}: wholesale & retail fancy goods in Sri Lanka</h1>`,
      `<p class="text-sm leading-relaxed">${escapeHtml(PUBLIC_PAGES['/about'].description)}</p>`,
      `<p class="text-sm"><a href="/shop" class="font-semibold text-[#2C6291] hover:underline">Browse all ${products.length || ''} products</a> with live stock, bulk prices and minimum order quantities.</p>`,
      groups.length ? `<section class="space-y-2"><h2 class="text-base font-bold">Categories</h2>${categoryLinks(groups)}</section>` : '',
      howToOrder,
      `<section class="space-y-2"><h2 class="text-base font-bold">Common questions</h2>${FAQ_GROUPS[0].items
        .slice(0, 3)
        .map((f) => `<h3 class="font-semibold">${escapeHtml(f.question)}</h3><p class="text-sm">${escapeHtml(f.answer)}</p>`)
        .join('')}<p class="text-sm"><a href="/faq" class="text-[#2C6291] hover:underline">All questions</a></p></section>`,
    ]
      .filter(Boolean)
      .join('\n')
  );
  // index.html is also the fallback for every route that has no file of its own (cart, admin,
  // new products...). Hide the home content there; splash-init.js sets data-route.
  home.head = '    <style>html[data-route]:not([data-route="/"]) #prerender{display:none}</style>';

  const files: PrerenderedFile[] = [
    page('index.html', home),
    page(
      'shop.html',
      staticPage(
        '/shop',
        [
          `<h1 class="text-2xl font-extrabold">Shop imported fancy goods at wholesale prices</h1>`,
          `<p class="text-sm">${escapeHtml(PUBLIC_PAGES['/shop'].description)}</p>`,
          ...groups.map(
            (g) =>
              `<section class="space-y-2"><h2 class="text-base font-bold"><a href="/categories/${escapeHtml(g.category.slug)}" class="hover:underline">${escapeHtml(g.category.name)}</a></h2>${productList(g.products)}</section>`
          ),
          howToOrder,
        ].join('\n')
      )
    ),
    page(
      'categories.html',
      staticPage(
        '/categories',
        [
          `<h1 class="text-2xl font-extrabold">Product categories</h1>`,
          `<p class="text-sm">${escapeHtml(PUBLIC_PAGES['/categories'].description)}</p>`,
          groups.length ? categoryLinks(groups) : '',
        ].join('\n')
      )
    ),
    page(
      'faq.html',
      staticPage('/faq', `<h1 class="text-2xl font-extrabold">Frequently asked questions</h1>\n${faqBody()}`, [['faq', faqJsonLd()]])
    ),
    page(
      'shipping.html',
      staticPage(
        '/shipping',
        [
          `<h1 class="text-2xl font-extrabold">Shipping & delivery</h1>`,
          `<ul class="space-y-1 text-sm"><li><strong>Where we deliver:</strong> ${escapeHtml(DELIVERY.area)}</li><li><strong>Courier:</strong> ${escapeHtml(DELIVERY.couriers.join(' and '))}</li><li><strong>Delivery time:</strong> usually ${escapeHtml(DELIVERY.days)} from dispatch</li><li><strong>Delivery charge:</strong> calculated when your order is dispatched</li></ul>`,
          `<p class="text-sm">Track your order on the <a href="/track-order" class="text-[#2C6291] hover:underline">order tracking page</a> or ask us on WhatsApp.</p>`,
        ].join('\n')
      )
    ),
    page(
      'about.html',
      staticPage(
        '/about',
        [
          `<h1 class="text-2xl font-extrabold">About ${SITE_NAME}</h1>`,
          `<p class="text-sm leading-relaxed">${escapeHtml(PUBLIC_PAGES['/about'].description)}</p>`,
          `<p class="text-sm">Visit us at ${escapeHtml(CONTACT.address)}, ${escapeHtml(CONTACT.hours)}.</p>`,
        ].join('\n'),
        [['about', aboutJsonLd()]]
      )
    ),
    { file: 'llms.txt', content: llmsTxt(input, groups) },
  ];

  if (hasCatalogue) {
    for (const c of categories) {
      files.push(page(`categories/${c.slug}.html`, categoryPage(c, products.filter((p) => p.category_slug === c.slug))));
    }
    for (const p of products) {
      files.push(page(`products/${p.slug}.html`, productPage(p, products)));
    }
    files.push({ file: 'llms-full.txt', content: llmsFullTxt(input, groups) });
    files.push({ file: 'sitemap.xml', content: sitemapXml(input) });
  }
  return files;
};
