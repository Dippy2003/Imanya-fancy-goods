// Runs after `vite build`: writes one real HTML page per public URL into dist/ so search engines
// and AI crawlers see each page's own title, description, structured data and content.
// See src/seo/prerender.ts. It never fails the build: if the catalogue cannot be loaded, it
// writes the fixed pages only and the live sitemap keeps coming from the API.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, loadEnv } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const env = loadEnv('production', root, '');
const siteUrl = (process.env.VITE_SITE_URL || env.VITE_SITE_URL || '').replace(/\/+$/, '');
const apiBase = (process.env.PRERENDER_API_URL || env.PRERENDER_API_URL || 'https://imanya-api.onrender.com/api/v1').replace(/\/+$/, '');
const PAGE_SIZE = 200;

const log = (msg) => console.log(`[prerender] ${msg}`);

if (!siteUrl || /localhost|your-domain/.test(siteUrl)) {
  log('VITE_SITE_URL is not set to the real domain: skipping pre-rendering.');
  process.exit(0);
}
if (process.env.SKIP_PRERENDER === '1') {
  log('SKIP_PRERENDER=1: skipping pre-rendering.');
  process.exit(0);
}

/** GET with a long timeout and retries: the API sleeps when idle and can take a minute to wake. */
async function getJson(url, attempts = 4) {
  let lastError;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(90_000), headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastError = err;
      log(`${url} failed (${err.message}), attempt ${i} of ${attempts}`);
      if (i < attempts) await new Promise((r) => setTimeout(r, 5_000 * i));
    }
  }
  throw lastError;
}

async function loadCatalogue() {
  const cats = await getJson(`${apiBase}/public/categories`);
  const first = await getJson(`${apiBase}/public/products?page=1&limit=${PAGE_SIZE}`);
  const totalPages = Math.max(1, first.meta?.total_pages || 1);
  const pages = [first.data || []];
  for (let page = 2; page <= totalPages; page++) {
    const res = await getJson(`${apiBase}/public/products?page=${page}&limit=${PAGE_SIZE}`);
    pages.push(res.data || []);
  }
  const seen = new Set();
  const products = pages.flat().filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  const total = first.meta?.total_items;
  if (total && products.length < total) throw new Error(`got ${products.length} of ${total} products`);
  return { categories: (cats.data || []).filter((c) => c.is_active), products };
}

let catalogue = { categories: [], products: [] };
try {
  catalogue = await loadCatalogue();
  log(`loaded ${catalogue.products.length} products in ${catalogue.categories.length} categories from ${apiBase}`);
} catch (err) {
  log(`could not load the catalogue (${err.message}): writing the fixed pages only.`);
}

const server = await createServer({
  root,
  configFile: false,
  mode: 'production',
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
});
try {
  const { buildPrerenderedSite } = await server.ssrLoadModule('/src/seo/prerender.ts');
  const template = await readFile(path.join(dist, 'index.html'), 'utf8');
  const files = buildPrerenderedSite({
    template,
    siteUrl,
    categories: catalogue.categories,
    products: catalogue.products,
    date: new Date().toISOString().slice(0, 10),
  });
  for (const { file, content } of files) {
    const target = path.join(dist, file);
    if (!target.startsWith(dist + path.sep)) throw new Error(`refusing to write outside dist: ${file}`);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  log(`wrote ${files.length} files`);
} finally {
  await server.close();
}
