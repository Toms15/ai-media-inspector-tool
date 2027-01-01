/*
 * Makes schizzi.html and schizzi.png from marks/ and lockup/. From the root of the repo, with Node 24:
 *   node packages/web/prototype/logo/giro-4/make.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const here = import.meta.dirname;
const LINES = [
  'La faccia del blocco si stacca e diventa il punto della «i».',
  'Due barre vuote, unite da un solo pieno.',
  'Il punto ha lasciato la sua impronta nell’asta.',
  'Una «i» tracciata con una linea sola.',
  'Dall’immagine esce il pezzo che la descrive.',
  'Un angolo dell’immagine porta un segno.',
  'Si piega il bordo, e si vede il retro.',
  'Un foglio, e la sua stampa.',
];
const numbers = LINES.map((_, index) => index + 1);
const BLACK = '#111111';
const WHITE = '#ffffff';
const GREEN = '#155e63';
const uri = (path, color) => `data:image/svg+xml,${encodeURIComponent(readFileSync(join(here, `${path}.svg`), 'utf8').replaceAll('currentColor', color))}`;
const mark = (number, size, color = BLACK, small = false) => `<img src="${uri(`marks/${number}${small ? '-piccolo' : ''}`, color)}" width="${size}" height="${size}" alt="">`;
const lockup = (number, color = BLACK) => `<img class="lockup" src="${uri(`lockup/${number}`, color)}" alt="Imprinta">`;

const sketch = (number) => `<div class="sketch"><b>${number}</b>${mark(number, 160)}${lockup(number)}<div class="sizes">${mark(number, 32)}${mark(number, 16, BLACK, true)}</div><p>${LINES[number - 1]}</p></div>`;
const band = (name, color) => `<div class="band ${name}">${numbers.map((number) => `<div>${mark(number, 64, color)}${lockup(number, color)}${mark(number, 16, color, true)}</div>`).join('')}</div>`;
writeFileSync(join(here, 'schizzi.html'), `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Logo di Imprinta: otto schizzi</title><link rel="icon" href="data:,"><style>
*{box-sizing:border-box}body{margin:0;background:#fff;color:#111;font:15px/1.45 ui-sans-serif,system-ui,sans-serif}img{display:block;flex:none}
.sheet{display:grid;grid-template-columns:repeat(4,1fr);gap:88px 24px;max-width:1500px;margin:0 auto;padding:64px 56px 88px}
.sketch{display:grid;justify-items:center;align-content:start}b{justify-self:start;font-weight:500;color:#8a8a8a}.sketch>img:first-of-type{margin:12px 0 44px}.lockup{height:44px;width:auto}
.sizes{display:flex;align-items:center;gap:24px;height:32px;margin:36px 0 26px}p{margin:0;max-width:240px;text-align:center;text-wrap:balance;color:#555}
.band{display:grid;grid-template-columns:repeat(8,1fr);gap:16px;padding:56px max(40px,calc(50% - 710px))}.band div{display:grid;justify-items:center;gap:30px}.band .lockup{height:28px}
.dark{background:#0a0a0a}@media(max-width:1000px){.sheet{grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}.band{grid-template-columns:repeat(4,1fr);gap:48px 8px}.band .lockup{height:20px}}
</style></head><body><div class="sheet">${numbers.map(sketch).join('')}</div>${band('dark', WHITE)}${band('green', GREEN)}</body></html>
`);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1500, height: 1000 }, offline: true });
const page = await context.newPage();
await page.goto(`file://${join(here, 'schizzi.html')}`);
await page.screenshot({ path: join(here, 'schizzi.png'), fullPage: true });
await browser.close();
