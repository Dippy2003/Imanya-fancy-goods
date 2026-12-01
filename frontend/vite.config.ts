import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Replaces __SITE_URL__ in index.html with VITE_SITE_URL so canonical, Open Graph
 * and structured-data URLs are absolute (crawlers and link previews require that).
 */
const siteUrlPlugin = (siteUrl: string, warnIfMissing: boolean): Plugin => ({
  name: 'imanya-site-url',
  configResolved() {
    if (warnIfMissing) {
      console.warn(
        '\n[seo] VITE_SITE_URL is not set — canonical and share URLs will point to localhost.\n' +
          '      Set it in frontend/.env (e.g. VITE_SITE_URL=https://www.your-domain.lk) before deploying.\n',
      );
    }
  },
  transformIndexHtml(html) {
    return html.replace(/__SITE_URL__/g, siteUrl);
  },
  // robots.txt lives in seo/robots.txt so its Sitemap line can use the real domain
  configureServer(server) {
    server.middlewares.use('/robots.txt', (_req, res) => {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(renderRobots(siteUrl));
    });
  },
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'robots.txt', source: renderRobots(siteUrl) });
  },
});

const renderRobots = (siteUrl: string): string =>
  readFileSync(fileURLToPath(new URL('./seo/robots.txt', import.meta.url)), 'utf8').replace(/__SITE_URL__/g, siteUrl);

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');
  const siteUrl = (env.VITE_SITE_URL || 'http://localhost:5173').replace(/\/+$/, '');

  return {
    plugins: [react(), siteUrlPlugin(siteUrl, command === 'build' && !env.VITE_SITE_URL)],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8081',
          changeOrigin: true,
        },
        '/uploads': {
          target: 'http://127.0.0.1:8081',
          changeOrigin: true,
        },
        '/sitemap.xml': {
          target: 'http://127.0.0.1:8081',
          changeOrigin: true,
        },
      },
    },
    build: {
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom', 'react-router-dom'],
            'vendor-icons': ['lucide-react'],
          },
        },
      },
    },
  };
});
