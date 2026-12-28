// PROTOTYPE, throwaway: builds and serves the page of packages/web with the variants. The page's own build never uses it.
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { thirdPartyNotices } from '../../../../build/third-party-notices.ts';

/** The real page, CSP included, with the prototype's script in place of its own. */
const prototypePage = {
  name: 'prototype-page',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => {
      if (!html.includes('/src/main.tsx')) throw new Error('index.html no longer loads /src/main.tsx');
      return html.replace('/src/main.tsx', '/src/prototype/main.tsx');
    },
  },
};

export default defineConfig({
  root: fileURLToPath(new URL('../..', import.meta.url)),
  cacheDir: fileURLToPath(new URL('../../../../node_modules/.vite-prototype', import.meta.url)),
  plugins: [prototypePage, tailwindcss(), thirdPartyNotices({ alsoUsed: ['tailwindcss'], publish: true })],
  base: './',
  build: {
    // Under `dist`, which git ignores.
    outDir: 'dist/prototype',
    emptyOutDir: true,
    modulePreload: false,
    chunkSizeWarningLimit: 600,
    rolldownOptions: { checks: { moduleLevelDirective: false } },
  },
  server: { host: 'localhost', port: 4195, strictPort: true, hmr: false, ws: false },
  preview: { host: 'localhost', port: 4195, strictPort: true },
});
