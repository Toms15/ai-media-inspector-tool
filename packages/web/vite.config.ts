import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { languagePages } from './language-pages.ts';
import { thirdPartyNotices } from '../../build/third-party-notices.ts';

export default defineConfig({
  // No plugin for React: Vite compiles JSX by itself, and the CSP leaves no use for Fast Refresh.
  plugins: [languagePages(), tailwindcss(), thirdPartyNotices({ alsoUsed: ['tailwindcss', 'tw-animate-css'], publish: true })],
  // Relative, so that the page works in a subfolder too, as on GitHub Pages.
  base: './',
  build: {
    // Its polyfill would use fetch, which the page's CSP forbids.
    modulePreload: false,
    // Libraries mark their client modules for servers that render React. Here they all are.
    rolldownOptions: { checks: { moduleLevelDirective: false } },
  },
  // The dev server keeps the page's CSP, so it cannot push changes: reload by hand.
  server: { hmr: false, ws: false },
});
