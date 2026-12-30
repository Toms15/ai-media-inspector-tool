import { defineConfig } from 'vite';
// As in packages/web: no preload polyfill, relative addresses.
export default defineConfig({ base: './', build: { modulePreload: false, chunkSizeWarningLimit: 20000, assetsInlineLimit: 0 } });
