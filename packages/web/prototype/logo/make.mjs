/*
 * Makes confronto.html and the PNGs of the logo prototype from marks/*.svg.
 * From the root of the repo, with Node 24:
 *   npm run build -w packages/web && node packages/web/prototype/logo/make.mjs
 * No server and no network: the built page is read from dist/ by the browser of Playwright.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { chromium } from '@playwright/test';

const here = import.meta.dirname;
const dist = join(here, '../../dist');
const svg = (name) => readFileSync(join(here, 'marks', `${name}.svg`), 'utf8').trim();
const uri = (text) => `data:image/svg+xml,${encodeURIComponent(text)}`;
const png = (buffer) => `data:image/png;base64,${buffer.toString('base64')}`;
const mark = (name, color) => uri(svg(name).replaceAll('currentColor', color ?? '#000'));

const NAME = 'Imprinta – AI Image Provenance';
const LEAD = 'Trova le immagini che dichiarano l’uso dell’IA, o dichiaralo tu.';
const VARIANTS = [
  { id: 'a', letter: 'A', title: 'L’icona del plugin', idea: 'Una foto e una lente che ne mostra le righe di dati. In piccolo resta solo la lente.' },
  { id: 'b', letter: 'B', title: 'Matrice e stampa', idea: 'La «I» di Imprinta, metà incisa nel blocco e metà stampata sul foglio: la stessa forma e la sua impronta.' },
  { id: 'c', letter: 'C', title: 'Il riflesso', idea: 'La montagna di ogni icona di immagine, che sotto si riflette in righe di dati: l’immagine e ciò che porta con sé.' },
];

const browser = await chromium.launch();

// --- The real page, as built: its header and its opening, with its own styles.
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
async function realPage() {
  const context = await browser.newContext({ locale: 'it-IT', viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname;
    const file = normalize(path === '/' ? '/index.html' : path);
    try {
      return route.fulfill({ body: readFileSync(join(dist, file)), contentType: TYPES[file.split('.').pop()] ?? 'text/plain' });
    } catch {
      return route.abort();
    }
  });
  await page.goto('http://imprinta.test/');
  await page.getByRole('heading', { level: 1 }).waitFor();
  if (!(await page.getByText(LEAD).count())) throw new Error('The page is not in Italian, or its sentence has changed.');
  const opening = await page.locator('#root').innerHTML();
  await page.locator('header nav a').nth(1).click();
  await page.locator('header h1').waitFor();
  const header = await page.locator('header').evaluate((element) => element.outerHTML);
  const css = await page.evaluate(() => [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText)).join('\n'));
  await context.close();
  return { opening, header, css };
}
const real = await realPage();

// --- Real renders at 16 and 32 px, for the enlargements.
const GROUNDS = { light: '#ffffff', grey: '#dee1e6', dark: '#202124' };
async function raster(name, size, ground) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:${ground}"><img src="${mark(name)}" width="${size}" height="${size}" style="display:block">`);
  await page.locator('img').evaluate((image) => image.decode());
  const shot = await page.screenshot();
  await page.close();
  return png(shot);
}

// --- The image for shared links.
const SANS = 'ui-sans-serif, system-ui, sans-serif';
const SHARED = {
  a: { ground: '#f6f3ec', ink: '#0f3b3d', soft: '#2c5f5c' },
  b: { ground: '#ffffff', ink: '#171717', soft: '#525252' },
  c: { ground: '#2b62d6', ink: '#ffffff', soft: '#ffffff' },
};
async function shared(id) {
  const { ground, ink, soft } = SHARED[id];
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<body style="margin:0;width:1200px;height:630px;box-sizing:border-box;padding:0 76px;background:${ground};font-family:${SANS};display:flex;align-items:center;gap:${id === 'b' ? 72 : 56}px">
    <img src="${mark(`${id}-full`)}" style="width:${id === 'b' ? 340 : 380}px;flex:none">
    <div><div style="font-size:112px;font-weight:600;letter-spacing:-.035em;line-height:1;color:${ink}">Imprinta</div>
    <div style="font-size:46px;font-weight:600;letter-spacing:-.02em;margin-top:14px;color:${ink}">AI Image Provenance</div>
    <div style="font-size:36px;line-height:1.35;margin-top:36px;color:${soft};text-wrap:balance">${LEAD}</div></div>`);
  await page.locator('img').evaluate((image) => image.decode());
  const shot = await page.screenshot({ path: join(here, `link-${id}.png`) });
  await page.close();
  return png(shot);
}

// --- Parts of the comparison page.
const script = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
const frame = (kind, id, theme) => `<iframe class="${kind}" data-kind="${kind}" data-id="${id}" data-theme="${theme}" title="${kind} ${id} ${theme}"></iframe>`;
const neutral = (fill, shape) => uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${shape === 'dot' ? `<circle cx="8" cy="8" r="7" fill="${fill}"/>` : `<rect x="1" y="1" width="14" height="14" rx="3" fill="${fill}"/>`}</svg>`);
const tab = (icon, text, active) => `<div class="tab${active ? ' on' : ''}"><img src="${icon}" width="16" height="16" alt=""><span>${text}</span></div>`;
const tabs = (id, theme) => {
  const own = mark(`${id}-small`);
  return `<div class="tabs ${theme}">${tab(neutral('#3a7d44', 'dot'), 'Posta in arrivo')}${tab(own, NAME, true)}${tab(neutral('#8a8f98'), 'Redazione')}${tab(own, NAME)}${tab(neutral('#b5543c', 'dot'), 'Archivio foto')}</div>`;
};
const phone = (id, theme) => {
  const apps = ['#7f9c8b', '#c9a46a', '#8d93a8', '#b07f78', '#6d8fa3', '#a5a58d', '#94859c'];
  const app = (image, text) => `<div class="app">${image}<span>${text}</span></div>`;
  const other = (fill, index) => app(`<i style="background:${fill}"></i>`, ['Foto', 'Note', 'Mappe', 'Musica', 'Meteo', 'Posta', 'Orologio'][index]);
  return `<div class="phone ${theme}">${apps.slice(0, 5).map(other).join('')}${app(`<img src="${mark(`${id}-phone`)}" alt="">`, 'Imprinta')}${apps.slice(5).map((fill, index) => other(fill, index + 5)).join('')}</div>`;
};
const chat = (image, theme) => `<div class="chat ${theme}"><div class="bubble"><img src="${image}" alt=""><b>${NAME}</b><small>${LEAD}</small></div><div class="bubble text">Per controllare le foto prima di pubblicarle.</div></div>`;
const pixels = async (id, size) => (await Promise.all(Object.values(GROUNDS).map(async (ground) => {
  const image = await raster(`${id}-small`, size, ground);
  return `<figure style="background:${ground}"><img class="crisp" src="${image}" width="128" height="128" alt=""><img src="${image}" width="${size}" height="${size}" alt=""></figure>`;
}))).join('');

async function section({ id, letter, title, idea }) {
  const link = await shared(id);
  const pair = (make) => `<div class="pair">${make('light')}${make('dark')}</div>`;
  return `<section id="${id}"><h2>${letter} · ${title}</h2><p class="idea">${idea}</p>
  <h3>Il segno, grande</h3>
  ${pair((theme) => `<div class="large ${theme}"><img src="${mark(`${id}-full`)}" width="160" alt="Segno intero"><img src="${mark(`${id}-small`)}" width="96" alt="Forma piccola"><div class="lock"><img src="${mark(`${id}-full`)}" width="44" alt=""><span>${NAME}</span></div></div>`)}
  <h3>Nell’intestazione della pagina <small>copia di quella vera · segno a 24 px</small></h3>
  ${['light', 'dark'].map((theme) => frame('header', id, theme)).join('')}
  <h3>Nell’apertura della pagina <small>segno a 64 px</small></h3>
  ${pair((theme) => frame('opening', id, theme))}
  <h3>Nella scheda del browser <small>16 px, misura reale</small></h3>
  ${pair((theme) => tabs(id, theme))}
  <h3>Pixel veri, ingranditi <small>resa a 16 px (×8) e a 32 px (×4), ciascuna accanto alla misura reale; su bianco, grigio e scuro</small></h3>
  <div class="pair"><div class="pixels">${await pixels(id, 16)}</div><div class="pixels">${await pixels(id, 32)}</div></div>
  <h3>Sul telefono <small>icona da 180 px: nella schermata e intera</small></h3>
  ${pair((theme) => `<div class="phones ${theme}">${phone(id, theme)}<img class="icon180" src="${mark(`${id}-phone`)}" width="180" height="180" alt=""></div>`)}
  <h3>Link condiviso in una chat <small>immagine da 1200 × 630</small></h3>
  ${pair((theme) => chat(link, theme))}
  <h3>In un solo colore</h3>
  ${pair((theme) => {
    const color = theme === 'light' ? '#171717' : '#fafafa';
    return `<div class="large ${theme}"><img src="${mark(`${id}-mono`, color)}" width="120" alt=""><img src="${mark(`${id}-small-mono`, color)}" width="64" alt=""><img src="${mark(`${id}-small-mono`, color)}" width="32" alt=""><img src="${mark(`${id}-small-mono`, color)}" width="16" alt=""></div>`;
  })}
  </section>`;
}

const style = `
*{box-sizing:border-box}body{margin:0 auto;max-width:1480px;padding:28px 28px 60px;background:#f1f1ef;color:#171717;font:15px/1.45 ${SANS}}
h1{font-size:28px;margin:0 0 4px;letter-spacing:-.02em}h2{font-size:26px;margin:0;letter-spacing:-.02em}h3{font-size:15px;margin:26px 0 8px}h3 small{font-weight:400;color:#5c5c5c;margin-left:6px}
.idea{margin:4px 0 0;font-size:17px;max-width:900px}section{margin:28px -20px 0;padding:24px 20px;border-top:2px solid #171717}
.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,560px),1fr));gap:16px}
.light{background:#fff;color:#0a0a0a}.dark{background:#0a0a0a;color:#fafafa}
iframe{display:block;width:100%;border:1px solid #ccc;border-radius:8px;background:#fff}iframe.header{height:96px;margin-bottom:12px}iframe.opening{height:600px}
.large{display:flex;flex-wrap:wrap;align-items:center;gap:28px;padding:28px;border-radius:8px}.lock{display:flex;align-items:center;gap:12px;font-size:22px;font-weight:600;letter-spacing:-.02em}
.tabs{display:flex;align-items:flex-end;padding:8px 8px 0;border-radius:8px;overflow:hidden;font-size:12px;height:46px}.tabs.light{background:#dee1e6;color:#3c4043}.tabs.dark{background:#202124;color:#bdc1c6}
.tab{display:flex;align-items:center;gap:8px;flex:1 1 0;min-width:0;height:38px;padding:0 12px;border-radius:8px 8px 0 0}.tab img{flex:none}.tab span{overflow:hidden;white-space:nowrap}.light .on{background:#fff;color:#1f1f1f}.dark .on{background:#3c4043;color:#fff}
.pixels{display:flex;gap:10px}figure{margin:0;padding:14px;display:flex;align-items:flex-end;gap:12px;border-radius:8px}.crisp{image-rendering:pixelated}
.phones{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-around;gap:24px;padding:24px;border-radius:8px}.phones.light{background:#fff}
.phone{display:grid;grid-template-columns:repeat(4,60px);gap:18px 22px;padding:26px 24px;border-radius:30px;font-size:11px;text-align:center}.phone.light{background:#d5dfe6}.phone.dark{background:#1d2530}
.app i,.app img{display:block;width:60px;height:60px;border-radius:14px;margin-bottom:5px}.icon180{border-radius:40px;box-shadow:0 0 0 1px #8884}
.chat{padding:20px;border-radius:8px}.chat.light{background:#e8e4dc}.chat.dark{background:#101a20}.bubble{width:min(100%,440px);margin-left:auto;border-radius:12px;padding:5px 5px 10px;display:grid;gap:3px}.bubble img{width:100%;border-radius:8px;display:block;margin-bottom:5px}.bubble b,.bubble small{padding:0 8px}.bubble small{font-size:13px;opacity:.8}
.light .bubble{background:#dcefd6}.dark .bubble{background:#1f4038}.bubble.text{margin-top:8px;padding:9px 13px;width:fit-content}
.first{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin:10px -12px 0;padding:12px}.card{background:#fff;border-radius:10px;padding:18px;min-width:0}.card h2{font-size:20px;margin-bottom:12px}.card .large{padding:22px;justify-content:center;margin-bottom:12px}.card .lock{font-size:17px;gap:9px}.card .lock img{width:28px}.card .idea{font-size:15px;min-height:66px;margin-bottom:12px}.card .tabs{margin-bottom:12px}.card .tab:nth-child(n+4){display:none}.card .link{width:100%;display:block;border-radius:8px;box-shadow:0 0 0 1px #0002}
@media(max-width:900px){.first{grid-template-columns:1fr}.pixels{flex-wrap:wrap}}`;

const first = async ({ id, letter, title, idea }) => `<div class="card"><h2>${letter} · ${title}</h2><p class="idea">${idea}</p>${['light', 'dark'].map((theme) => `<div class="large ${theme}" style="border:1px solid #ddd"><img src="${mark(`${id}-full`)}" width="130" alt=""><img src="${mark(`${id}-small`)}" width="32" alt=""><img src="${mark(`${id}-small`)}" width="16" alt=""><div class="lock"><img src="${mark(`${id}-small`)}" alt=""><span>${NAME}</span></div></div>${tabs(id, theme)}`).join('')}<img class="link" src="${await shared(id)}" alt=""></div>`;

// Each frame is a document of its own, so that the real page's styles see the theme and the width they expect.
const filler = `
const REAL = ${script(real)};
const SMALL = ${script(Object.fromEntries(VARIANTS.map(({ id }) => [id, mark(`${id}-small`)])))};
const FULL = ${script(Object.fromEntries(VARIANTS.map(({ id }) => [id, mark(`${id}-full`)])))};
for (const frame of document.querySelectorAll('iframe')) {
  const { kind, id, theme } = frame.dataset;
  const page = new DOMParser().parseFromString('<!doctype html><html lang="it"><head></head><body></body></html>', 'text/html');
  page.documentElement.dataset.theme = theme;
  const style = page.head.appendChild(page.createElement('style'));
  style.textContent = REAL.css + ' body{overflow:hidden} a,button{pointer-events:none}';
  page.body.innerHTML = kind === 'header' ? REAL.header : REAL.opening;
  const image = page.createElement('img');
  image.alt = '';
  const name = page.querySelector('h1');
  if (kind === 'header') {
    image.src = SMALL[id];
    image.style.cssText = 'width:24px;height:24px;flex:none;margin-right:2px';
  } else {
    image.src = FULL[id];
    image.style.cssText = 'width:64px;height:64px;margin:0 auto 12px';
  }
  name.before(image);
  if (kind === 'opening') name.style.paddingTop = '0';
  frame.srcdoc = '<!doctype html>' + page.documentElement.outerHTML;
}`;

const sections = [];
for (const variant of VARIANTS) sections.push(await section(variant));
const html = `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Logo di Imprinta: tre varianti</title>
<link rel="icon" href="data:,"><style>${style}</style></head><body>
<h1>Logo di Imprinta: tre varianti</h1><p style="margin:0">Prototipo per la scelta. I 16 px sono a misura reale con lo zoom del browser al 100%.</p>
<div class="first">${(await Promise.all(VARIANTS.map(first))).join('')}</div>
${sections.join('\n')}
<script>${filler}</script></body></html>
`;
writeFileSync(join(here, 'confronto.html'), html);

// --- The sheets, from the page itself opened as a file, with the network off.
const context = await browser.newContext({ viewport: { width: 1536, height: 1000 }, offline: true });
const page = await context.newPage();
page.on('console', (message) => console.log('console:', message.text()));
page.on('request', (request) => /^(data|file|about|blob):/.test(request.url()) || console.log('REQUEST', request.url()));
await page.goto(`file://${join(here, 'confronto.html')}`);
await page.waitForLoadState('load');
await page.waitForTimeout(800);
await page.locator('.first').screenshot({ path: join(here, 'confronto.png') });
for (const { id } of VARIANTS) await page.locator(`#${id}`).screenshot({ path: join(here, `variante-${id}.png`) });
await browser.close();
