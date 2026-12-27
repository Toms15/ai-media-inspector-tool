// PROTOTYPE, throwaway: serves the page of packages/web with the variants. Never used by a build.
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const EXCLUSION = "@source not './prototype';";

/** The real page, with the prototype's script, its classes, and `blob:` images allowed. */
const prototypePage = {
  name: 'prototype-page',
  enforce: 'pre',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) =>
      html.replace('/src/main.tsx', '/src/prototype/main.tsx').replace('img-src data:;', 'img-src data: blob:;'),
  },
  transform(code, id) {
    if (!id.split('?')[0].endsWith('/src/page.css')) return;
    if (!code.includes(EXCLUSION)) throw new Error('page.css no longer leaves the prototype out');
    return { code: code.replace(EXCLUSION, ''), map: null };
  },
};

export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  // Not the cache of the normal dev server.
  cacheDir: fileURLToPath(new URL('../../../../node_modules/.vite-prototype', import.meta.url)),
  plugins: [prototypePage, tailwindcss()],
  server: { host: 'localhost', port: 4190, strictPort: true, hmr: false, ws: false },
});
