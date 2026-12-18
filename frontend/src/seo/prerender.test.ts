import { describe, expect, it } from 'vitest';
import type { Category, Product } from '../types';
import { buildPrerenderedSite, isSafeSlug } from './prerender';
import { imageAlt } from './structuredData';
import indexHtml from '../../index.html?raw';

const SITE = 'https://shop.example.lk';
const template = indexHtml.replace(/__SITE_URL__/g, SITE);

const category = (over: Partial<Category> = {}): Category => ({
  id: 1,
  name: 'Hair Accessories',
  slug: 'hair-accessories',
  description: '',
  is_active: true,
  created_at: '2026-12-01T00:00:00Z',
  ...over,
});

const product = (over: Partial<Product> = {}): Product =>
  ({
    id: 'p1',
    category_id: 1,
    category_name: 'Hair Accessories',
    category_slug: 'hair-accessories',
    sku: 'Y025',
    name: 'HAIR CLIP LARGE',
    slug: 'hair-clip-large-y025',
    description: 'Large rectangular hair claw clip with a firm spring grip.',
    unit_of_measure: 'UNIT',
    selling_price: 122,
    min_order_quantity: 12,
    is_discount_active: false,
    discounted_price: 122,
    in_stock: true,
    images: [{ id: 'i1', image_url: 'https://res.cloudinary.com/x/y025.jpg', alt_text: 'Y025.jpg', is_primary: true }],
    ...over,
  }) as unknown as Product;

const build = (products: Product[] = [product()], categories: Category[] = [category()]) =>
  buildPrerenderedSite({ template, siteUrl: SITE, categories, products, date: '2026-12-18' });

const fileOf = (files: ReturnType<typeof build>, name: string) => {
  const f = files.find((x) => x.file === name);
  if (!f) throw new Error(`${name} was not written`);
  return f.content;
};

const jsonLdBlocks = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

describe('buildPrerenderedSite', () => {
  it('writes a page per product and category, plus llms files and the sitemap', () => {
    const files = build().map((f) => f.file);
    expect(files).toEqual(
      expect.arrayContaining([
        'index.html',
        'shop.html',
        'categories.html',
        'faq.html',
        'shipping.html',
        'about.html',
        'categories/hair-accessories.html',
        'products/hair-clip-large-y025.html',
        'llms.txt',
        'llms-full.txt',
        'sitemap.xml',
      ])
    );
  });

  it('gives a product page its own title, canonical URL, content and valid structured data', () => {
    const html = fileOf(build(), 'products/hair-clip-large-y025.html');
    expect(html).toContain('<title>HAIR CLIP LARGE – Hair Accessories | Imanya Fancy Goods</title>');
    expect(html).toContain(`<link rel="canonical" href="${SITE}/products/hair-clip-large-y025" />`);
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html).toContain('<h1 class="text-2xl font-extrabold">HAIR CLIP LARGE</h1>');
    expect(html).toContain('Rs. 122 per unit');
    expect(html).toContain('alt="HAIR CLIP LARGE"');
    const types = jsonLdBlocks(html).flatMap((b) => (b['@graph'] ? b['@graph'].map((g: { '@type': string }) => g['@type']) : [b['@type']]));
    expect(types).toEqual(expect.arrayContaining(['Store', 'WebSite', 'Product', 'BreadcrumbList']));
    // The app picks the product up from here instead of waiting for the API.
    const data = html.match(/<script type="application\/json" id="prerender-product">([\s\S]*?)<\/script>/);
    expect(JSON.parse(data![1]).slug).toBe('hair-clip-large-y025');
  });

  it('escapes product text so it cannot break the page', () => {
    const html = fileOf(build([product({ name: 'Clip </script><b>x', description: '"quoted" & <tag>' })]), 'products/hair-clip-large-y025.html');
    expect(html).not.toContain('</script><b>x');
    expect(html).toContain('Clip &lt;/script&gt;&lt;b&gt;x');
    expect(() => jsonLdBlocks(html)).not.toThrow();
  });

  it('skips slugs that are not safe file names', () => {
    const files = build([product(), product({ id: 'p2', slug: '../../etc/passwd' })]).map((f) => f.file);
    expect(files.filter((f) => f.startsWith('products/'))).toEqual(['products/hair-clip-large-y025.html']);
    expect(isSafeSlug('a/b')).toBe(false);
    expect(isSafeSlug('hair-clip-large-y025')).toBe(true);
  });

  it('adds FAQPage data to the FAQ page and hides home content on other routes', () => {
    const files = build();
    expect(jsonLdBlocks(fileOf(files, 'faq.html')).some((b) => b['@type'] === 'FAQPage')).toBe(true);
    expect(fileOf(files, 'index.html')).toContain('html[data-route]:not([data-route="/"]) #prerender{display:none}');
  });

  it('describes the shop and lists categories in llms.txt', () => {
    const files = build();
    const llms = fileOf(files, 'llms.txt');
    expect(llms.startsWith('# Imanya Fancy Goods')).toBe(true);
    expect(llms).toContain('+94 77 515 8424');
    expect(llms).toContain(`[Hair Accessories](${SITE}/categories/hair-accessories): 1 product, from Rs. 122`);
    expect(fileOf(files, 'llms-full.txt')).toContain(
      `- [HAIR CLIP LARGE](${SITE}/products/hair-clip-large-y025) (SKU Y025, Rs. 122 per unit, minimum order 12, in stock)`
    );
    expect(fileOf(files, 'sitemap.xml')).toContain(`<loc>${SITE}/products/hair-clip-large-y025</loc>`);
  });

  it('writes only the fixed pages when the catalogue could not be loaded', () => {
    const files = build([], []).map((f) => f.file);
    expect(files).toEqual(['index.html', 'shop.html', 'categories.html', 'faq.html', 'shipping.html', 'about.html', 'llms.txt']);
  });
});

describe('imageAlt', () => {
  it('replaces photo file names with the product name', () => {
    expect(imageAlt({ name: 'Hair clip' }, 'Y025.jpg')).toBe('Hair clip');
    expect(imageAlt({ name: 'Hair clip' }, 'IMG-2026.12.01.jpeg')).toBe('Hair clip');
    expect(imageAlt({ name: 'Hair clip' }, 'Black hair clip, side view')).toBe('Black hair clip, side view');
    expect(imageAlt({ name: 'Hair clip' })).toBe('Hair clip');
  });
});
