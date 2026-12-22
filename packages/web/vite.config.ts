import { defineConfig } from 'vite';

export default defineConfig({
  // Relative, so that the page works in a subfolder too, as on GitHub Pages.
  base: './',
  // The preload polyfill would use fetch, which the page's CSP forbids.
  build: { modulePreload: false },
  // The dev server keeps the page's CSP, so it cannot push changes: reload by hand.
  server: { hmr: false, ws: false },
});
