// Writes the base64 module of the "direct" way, builds, and puts the SDK's worker beside the page.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'vite';
const wasm = readFileSync('node_modules/@contentauth/c2pa-wasm/pkg/c2pa_bg.wasm');
writeFileSync('src/wasm-base64.js', `export default '${wasm.toString('base64')}';\n`);
await build();
copyFileSync('node_modules/@contentauth/c2pa-web/dist/c2pa_worker.js', 'dist/c2pa_worker.js');
