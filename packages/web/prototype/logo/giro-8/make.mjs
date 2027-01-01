/*
 * Makes parola.html and the PNGs of the eighth round, from parole/*.svg and forma-piccola/*.svg.
 * From the root of the repo, with Node 24:
 *   npm run build -w packages/web && node packages/web/prototype/logo/giro-8/make.mjs
 * No server and no network: the built page is read from dist/ by the browser of Playwright.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { chromium } from '@playwright/test';

const here = import.meta.dirname;
const dist = join(here, '../../../dist');
const NAME = 'Imprinta – AI Image Provenance';
const LEAD = 'Trova le immagini che dichiarano l’uso dell’IA, o dichiaralo tu.';
const SANS = 'ui-sans-serif, system-ui, sans-serif';
const INK = { light: '#0a0a0a', dark: '#fafafa' };
const MARKS = [
  { id: 'w1', name: 'W1', text: 'Geometrico e calmo · Outfit 500' },
  { id: 'w2', name: 'W2', text: 'Neutro, un po’ più pesante · Inter 600' },
  { id: 'w3', name: 'W3', text: 'Largo, con più carattere · Mona Sans 500' },
];
const IDS = MARKS.map(({ id }) => id);

// --- Drawings. Every SVG is one colour, `currentColor`.
const read = (path) => readFileSync(join(here, path), 'utf8').trim();
const word = (id, kind = '') => read(`parole/${id}${kind}.svg`);
const small = read('forma-piccola/forma-piccola.svg');
const phoneIcon = read('forma-piccola/telefono.svg');
const uri = (text, color = INK.light) => `data:image/svg+xml,${encodeURIComponent(text.replaceAll('currentColor', color))}`;
const pairMark = (color) => uri(small, color);
const png = (buffer) => `data:image/png;base64,${buffer.toString('base64')}`;
const browser = await chromium.launch();


// --- The three words, large, with the small form beside them.
const natural = (text) => `<img src="${uri(text)}" alt="imprinta">`;
const firstRow = MARKS.map(({ id, name, text }) => `<div class="word"><b>${name}</b><img class="big" src="${uri(word(id))}" alt="imprinta"><div class="sizes"><img src="${pairMark()}" width="96" height="96" alt=""><img src="${pairMark()}" width="32" height="32" alt=""><img src="${pairMark()}" width="16" height="16" alt=""></div><p>${text}</p><div class="full">${natural(word(id, '-testata-una-riga'))}</div></div>`).join('');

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


async function raster(source, width, height, ground) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<body style="margin:0;background:${ground}"><img src="${source}" width="${width}" height="${height}" style="display:block">`);
  await page.locator('img').evaluate((element) => element.decode());
  const shot = await page.screenshot();
  await page.close();
  return png(shot);
}

// --- The image for shared links.
const links = {};
for (const id of IDS) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<body style="margin:0;width:1200px;height:630px;box-sizing:border-box;padding:0 100px;background:#0a0a0a;font-family:${SANS};display:flex;flex-direction:column;justify-content:center;gap:72px"><img src="${uri(word(id, '-due-righe'), '#fafafa')}" style="height:230px;align-self:flex-start"><div style="font-size:34px;line-height:1.3;color:#c8c8c8">${LEAD}</div>`);
  await page.locator('img').evaluate((element) => element.decode());
  links[id] = png(await page.screenshot());
  await page.close();
}

// --- Parts of the comparison page.
const script = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
const pair = (make) => `<div class="pair">${make('light')}${make('dark')}</div>`;
const frame = (kind, id, theme) => `<iframe class="${kind}" data-kind="${kind}" data-id="${id}" data-theme="${theme}" title="${kind} ${id} ${theme}"></iframe>`;
const neutral = (fill, round) => uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect x="1" y="1" width="14" height="14" rx="${round ? 7 : 3}" fill="${fill}"/></svg>`);
const tab = (icon, text, active) => `<div class="tab${active ? ' on' : ''}"><img src="${icon}" width="16" height="16" alt=""><span>${text}</span></div>`;
const tabs = (id, theme) => `<div class="tabs ${theme}">${tab(neutral('#3a7d44', true), 'Posta in arrivo')}${tab(pairMark(INK[theme]), NAME, true)}${tab(neutral('#8a8f98'), 'Redazione')}${tab(pairMark(INK[theme]), NAME)}${tab(neutral('#b5543c', true), 'Archivio foto')}</div>`;
const APPS = [['Foto', '#7f9c8b'], ['Note', '#c9a46a'], ['Mappe', '#8d93a8'], ['Musica', '#b07f78'], ['Meteo', '#6d8fa3'], ['Posta', '#a5a58d'], ['Orologio', '#94859c']];
const phone = (id, theme) => {
  const cells = APPS.map(([text, fill]) => `<div class="app"><i style="background:${fill}"></i><span>${text}</span></div>`);
  cells.splice(5, 0, `<div class="app"><img src="${uri(phoneIcon)}" alt=""><span>Imprinta</span></div>`);
  return `<div class="phone ${theme}">${cells.join('')}</div>`;
};
const chat = (id, theme) => `<div class="chat ${theme}"><div class="bubble"><img src="${links[id]}" alt=""><b>${NAME}</b><small>${LEAD}</small></div><div class="bubble text">Per controllare le foto prima di pubblicarle.</div></div>`;
const GROUNDS = [['#ffffff', INK.light], ['#dee1e6', INK.light], ['#202124', INK.dark]];
const sizeOf = (text) => /width="(\d+)" height="(\d+)"/.exec(text).slice(1).map(Number);
const pixels = async (size) => (await Promise.all(GROUNDS.map(async ([ground, color]) => {
  const image = await raster(pairMark(color), size, size, ground);
  return `<figure style="background:${ground}"><img class="crisp" src="${image}" width="128" height="128" alt=""><img src="${image}" width="${size}" height="${size}" alt=""></figure>`;
}))).join('');
const wordPixels = async (id) => {
  const [width, height] = sizeOf(word(id, '-testata'));
  return (await Promise.all([GROUNDS[0], ['#0a0a0a', INK.dark]].map(async ([ground, color]) => {
    const image = await raster(uri(word(id, '-testata'), color), width, height, ground);
    return `<figure style="background:${ground}"><img class="crisp" src="${image}" width="${width * 6}" height="${height * 6}" alt=""><img src="${image}" width="${width}" height="${height}" alt=""></figure>`;
  }))).join('');
};

const section = async ({ id, name, text }) => `<section id="s${id}"><h2>${name}</h2><p class="idea">${text}</p>
  <h3>Nell’intestazione della pagina <small>copia di quella vera · dal punto alla base, 19 px</small></h3>
  ${['light', 'dark'].map((theme) => frame('header', id, theme)).join('')}
  <h3>A 375 px di larghezza <small>solo la parola, perché il nome intero non ci sta</small></h3>
  <div class="narrows">${['light', 'dark'].map((theme) => frame('narrow', id, theme)).join('')}</div>
  <h3>Nell’apertura della pagina</h3>
  ${pair((theme) => frame('opening', id, theme))}
  <h3>Nella scheda del browser <small>16 px, misura reale</small></h3>
  ${pair((theme) => tabs(id, theme))}
  <h3>Pixel veri, ingranditi <small>la parola dell’intestazione (×6), la forma piccola a 16 px (×8) e a 32 px (×4), accanto alla misura reale</small></h3>
  <div class="pair">${await wordPixels(id)}</div>
  <div class="pair" style="margin-top:16px"><div class="pixels">${await pixels(16)}</div><div class="pixels">${await pixels(32)}</div></div>
  <h3>Sul telefono <small>icona da 180 px: nella schermata e intera</small></h3>
  ${pair((theme) => `<div class="phones ${theme}">${phone(id, theme)}<img class="icon180" src="${uri(phoneIcon)}" width="180" height="180" alt=""></div>`)}
  <h3>Link condiviso in una chat <small>immagine da 1200 × 630</small></h3>
  ${pair((theme) => chat(id, theme))}
  </section>`;

const style = `
*{box-sizing:border-box}body{margin:0 auto;max-width:1536px;padding:28px 36px 60px;background:#ececea;color:#171717;font:15px/1.45 ${SANS}}
h1{font-size:28px;margin:0 0 4px;letter-spacing:-.02em}h2{font-size:26px;margin:0;letter-spacing:-.02em}h3{font-size:15px;margin:26px 0 8px}h3 small{font-weight:400;color:#5c5c5c;margin-left:6px}
.idea{margin:4px 0 16px;font-size:17px;max-width:900px}section{margin:28px -20px 0;padding:24px 20px;border-top:2px solid #171717}
.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,560px),1fr));gap:16px}
.light{background:#fff;color:#0a0a0a}.dark{background:#0a0a0a;color:#fafafa}
iframe{display:block;width:100%;border:1px solid #ccc;border-radius:8px;background:#fff}iframe.header{height:96px;margin-bottom:12px}iframe.opening{height:620px}.narrows{display:flex;flex-wrap:wrap;gap:16px}iframe.narrow{width:375px;height:96px;flex:none;box-sizing:content-box}
.large{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-around;gap:28px;padding:44px 28px;border-radius:8px}.large img{max-width:100%}
.tabs{display:flex;align-items:flex-end;padding:8px 8px 0;border-radius:8px;overflow:hidden;font-size:12px;height:46px}.tabs.light{background:#dee1e6;color:#3c4043}.tabs.dark{background:#202124;color:#bdc1c6}
.tab{display:flex;align-items:center;gap:8px;flex:1 1 0;min-width:0;height:38px;padding:0 12px;border-radius:8px 8px 0 0}.tab img{flex:none}.tab span{overflow:hidden;white-space:nowrap}.light .on{background:#fff;color:#1f1f1f}.dark .on{background:#3c4043;color:#fff}
.pixels{display:flex;gap:10px}figure{margin:0;padding:14px;display:flex;align-items:flex-end;gap:12px;border-radius:8px}.crisp{image-rendering:pixelated}
.phones{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-around;gap:24px;padding:24px;border-radius:8px}
.phone{display:grid;grid-template-columns:repeat(4,60px);gap:18px 22px;padding:26px 24px;border-radius:30px;font-size:11px;text-align:center}.phone.light{background:#d5dfe6}.phone.dark{background:#2a3543}
.app i,.app img{display:block;width:60px;height:60px;border-radius:14px;margin-bottom:5px}.icon180{border-radius:40px;box-shadow:0 0 0 1px #8886}
.chat{padding:20px;border-radius:8px}.chat.light{background:#e8e4dc}.chat.dark{background:#101a20}.bubble{width:min(100%,440px);margin-left:auto;border-radius:12px;padding:5px 5px 10px;display:grid;gap:3px}.bubble img{width:100%;border-radius:8px;display:block;margin-bottom:5px}.bubble b,.bubble small{padding:0 8px}.bubble small{font-size:13px;opacity:.8}
.light .bubble{background:#dcefd6}.dark .bubble{background:#1f4038}.bubble.text{margin-top:8px;padding:9px 13px;width:fit-content}
.first{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin:12px -12px 0;padding:12px}.card{min-width:0}.card h2{font-size:17px;margin:0 0 10px}.cell{display:grid;justify-items:center;gap:36px;padding:40px 16px 30px;border-radius:8px}.cell+.tabs{margin:8px 0 12px}.big{width:132px}.lockup{width:100%;max-width:236px}.card .tab:nth-child(n+3){display:none}
.type{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:0 -12px;padding:12px}.type figure{background:#fff;display:block;padding:30px 26px}.type img{width:100%;display:block}.type figcaption{margin-top:18px;font-size:13px;color:#5c5c5c}
@media(max-width:1000px){.first{grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}.type{grid-template-columns:1fr}.pixels{flex-wrap:wrap}}`;

// Each frame is a document of its own, so that the real page's styles see the theme and the width they expect.
const both = (make) => ({ light: make(INK.light), dark: make(INK.dark) });
const byMark = (make) => Object.fromEntries(IDS.map((id) => [id, both((color) => make(id, color))]));
const filler = `
const REAL = ${script(real)};
const HEADER = ${script({ header: byMark((id, color) => uri(word(id, '-testata-una-riga'), color)), narrow: byMark((id, color) => uri(word(id, '-testata'), color)) })};
const OPENING = ${script(byMark((id, color) => uri(word(id, '-due-righe'), color)))};
for (const frame of document.querySelectorAll('iframe')) {
  const { kind, id, theme } = frame.dataset;
  const page = new DOMParser().parseFromString('<!doctype html><html lang="it"><head></head><body></body></html>', 'text/html');
  page.documentElement.dataset.theme = theme;
  page.head.appendChild(page.createElement('style')).textContent = REAL.css + ' body{overflow:hidden} a,button{pointer-events:none}';
  page.body.innerHTML = kind === 'opening' ? REAL.opening : REAL.header;
  const name = page.querySelector('h1');
  const add = (src, css, alt) => { const one = page.createElement('img'); one.src = src; one.alt = alt; one.style.cssText = css; name.append(one); };
  name.textContent = '';
  if (kind === 'opening') {
    name.style.paddingTop = '0';
    add(OPENING[id][theme], 'width:330px;max-width:100%;margin:12px auto 16px', ${script(NAME)});
  } else {
    add(HEADER[kind][id][theme], 'display:block;max-width:none', kind === 'header' ? ${script(NAME)} : 'Imprinta');
  }
  frame.srcdoc = '<!doctype html>' + page.documentElement.outerHTML;
}`;

const sections = [];
for (const one of MARKS) sections.push(await section(one));
const first = `.words{background:#fff;border-radius:12px;padding:40px 88px;margin:24px 0 48px}.word{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:90px;padding:64px 0}.word b{grid-column:1/-1;font-weight:500;color:#767676;margin-bottom:28px}.word img{display:block}.big{width:min(100%,680px);height:auto}.sizes{display:flex;align-items:center;gap:32px}.word p{margin:44px 0 0;color:#555}.full{margin-top:44px}@media(max-width:1000px){.words{padding:24px}.word{grid-template-columns:1fr;row-gap:28px}}`;
writeFileSync(join(here, 'parola.html'), `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Logo di Imprinta: la parola</title>
<link rel="icon" href="data:,"><style>${style}${first}</style></head><body>
<h1>Logo di Imprinta: la parola</h1><p style="margin:0">Due «i» identiche, tranne il punto: pieno in una, vuoto nell’altra. Le misure piccole sono reali con lo zoom del browser al 100%.</p>
<div class="words">${firstRow}</div>
${sections.join('\n')}
<script>${filler}</script></body></html>
`);

// --- The PNGs, from the pages themselves opened as files, with the network off.
const context = await browser.newContext({ viewport: { width: 1500, height: 1000 }, offline: true });
const page = await context.newPage();
page.on('console', (message) => console.log('console:', message.text()));
page.on('pageerror', (error) => console.log('error:', error.message));
page.on('request', (request) => /^(data|file|about|blob):/.test(request.url()) || console.log('REQUEST', request.url()));
await page.goto(`file://${join(here, 'parola.html')}`);
await page.waitForTimeout(1000);
await page.screenshot({ path: join(here, 'parola.png'), fullPage: true });
for (const id of IDS) await page.locator(`#s${id}`).screenshot({ path: join(here, `nella-pagina-${id}.png`) });
await browser.close();
