/*
 * Makes schizzi.html and schizzi.png from marks/*.svg. From the root of the repo, with Node 24:
 *   node packages/web/prototype/logo/giro-3/make.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const here = import.meta.dirname;
const FAMILIES = [
  ['L’immagine porta un segno', 'Una foto con un piccolo taglio o una linguetta: la dichiarazione che viaggia con il file.'],
  ['L’immagine e i suoi dati', 'La foto e, sotto o dentro, una o due righe: quello che il file dice di sé.'],
  ['Lo strato sotto', 'Un taglio netto nella foto lascia vedere che cosa c’è sotto la superficie.'],
  ['La «i»', 'L’iniziale di Imprinta, che è anche il segno dell’informazione, dentro una foto: il punto è il sole.'],
  ['L’impronta nella foto', 'Un sole e una collina ridotti al minimo, premuti nella forma o lasciati come traccia.'],
  ['Immagine e IA', 'Una foto in cui qualcosa è fatto da una macchina: dal morbido al quadrato, dall’intero ai pixel.'],
];
const FAVOURITES = [3, 6, 13, 20, 23];
const uri = (number, color) => `data:image/svg+xml,${encodeURIComponent(readFileSync(join(here, 'marks', `${String(number).padStart(2, '0')}.svg`), 'utf8').replaceAll('currentColor', color))}`;
const image = (number, size, color = '#0a0a0a') => `<img src="${uri(number, color)}" width="${size}" height="${size}" alt="">`;
const label = (number) => `<b>${number}${FAVOURITES.includes(number) ? '<i title="Fra i miei cinque preferiti"></i>' : ''}</b>`;

const sketch = (number) => `<div class="sketch">${label(number)}<div class="sizes">${image(number, 110)}${image(number, 32)}${image(number, 16)}</div><div class="name">${image(number, 28)}<span>Imprinta</span></div></div>`;
const family = ([title, idea], index) => `<section><h2>${index + 1}. ${title}</h2><p>${idea}</p><div class="row">${[1, 2, 3, 4].map((place) => sketch(index * 4 + place)).join('')}</div></section>`;
writeFileSync(join(here, 'schizzi.html'), `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Logo di Imprinta: 24 schizzi</title><link rel="icon" href="data:,"><style>
*{box-sizing:border-box}body{margin:0 auto;max-width:1500px;padding:32px 40px 40px;background:#fff;color:#0a0a0a;font:16px/1.4 ui-sans-serif,system-ui,sans-serif}
h1{margin:0;font-size:28px;letter-spacing:-.02em}h2{margin:0;font-size:20px;letter-spacing:-.01em}p{margin:2px 0 0;color:#555}img{display:block;flex:none}
i{display:inline-block;width:9px;height:9px;border-radius:50%;background:#d6401f;margin-left:7px;vertical-align:1px}
section{margin-top:26px;padding-top:18px;border-top:1px solid #ddd}.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:20px;margin-top:16px}
b{font-size:17px}.sizes{display:flex;align-items:flex-end;gap:22px;margin:8px 0 18px}.name{display:flex;align-items:center;gap:9px;font-size:24px;font-weight:600;letter-spacing:-.025em}
.dark{display:grid;grid-template-columns:repeat(12,1fr);gap:26px 10px;margin:34px -40px -40px;padding:34px 40px;background:#0a0a0a;color:#fafafa}.dark div{display:grid;justify-items:center;gap:10px}.dark b{font-size:14px;font-weight:500}
@media(max-width:900px){.dark{grid-template-columns:repeat(4,1fr)}}
</style></head><body><h1>Logo di Imprinta: 24 schizzi</h1><p>Ogni schizzo è grande, poi a 32 e a 16 px reali, poi accanto al nome. Il punto <i style="margin:0 2px"></i> segna i miei cinque preferiti.</p>
${FAMILIES.map(family).join('\n')}
<div class="dark">${Array.from({ length: 24 }, (_, index) => `<div>${image(index + 1, 48, '#fafafa')}${label(index + 1)}</div>`).join('')}</div></body></html>
`);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1500, height: 1000 }, offline: true });
const page = await context.newPage();
await page.goto(`file://${join(here, 'schizzi.html')}`);
await page.screenshot({ path: join(here, 'schizzi.png'), fullPage: true });
await browser.close();
