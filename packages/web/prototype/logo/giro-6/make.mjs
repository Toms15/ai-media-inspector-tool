/*
 * Makes the lockups, schizzi.html, nella-pagina.html and the PNGs of the sixth round, from marks/*.svg and lettere.json.
 * From the root of the repo, with Node 24:
 *   npm run build -w packages/web && node packages/web/prototype/logo/giro-6/make.mjs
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
  { id: '7a', text: 'L’originale, ridisegnato: la piega è più ampia.' },
  { id: '7b', text: 'La piega è grande: conta il retro.' },
  { id: '7c', text: 'Non un disco, ma un’immagine.' },
  { id: '8a', text: 'L’originale, ridisegnato: i due piani non si toccano.' },
  { id: '8b', text: 'L’immagine sta davanti, i dati dietro.' },
  { id: '8c', text: 'L’immagine è larga, i dati sono densi.' },
];
const IDS = MARKS.map(({ id }) => id);

// --- Drawings. Every SVG is one colour, `currentColor`.
const read = (path) => readFileSync(join(here, path), 'utf8').trim();
const original = (number, small) => read(`../giro-4/marks/${number}${small ? '-piccolo' : ''}.svg`);
const file = (id, small = false) => (id.length === 1 ? original(id, small) : read(`marks/${id}${small ? '-piccolo' : ''}.svg`));
const inner = (text) => text.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '').trim();
const letters = JSON.parse(read('lettere.json'));
const uri = (text, color = INK.light) => `data:image/svg+xml,${encodeURIComponent(text.replaceAll('currentColor', color))}`;
const mark = (id, color, small) => uri(file(id, small), color);
const png = (buffer) => `data:image/png;base64,${buffer.toString('base64')}`;
const LINE = 'fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"';

const browser = await chromium.launch();

/** From where to where each mark goes, its line included: the name is as far from all. */
const edges = {};
{
  const page = await browser.newPage();
  for (const id of ['7', '8', ...IDS]) {
    await page.setContent(`<body style="margin:0">${file(id).replace('<svg', '<svg width="64" height="64" style="display:block"')}`);
    edges[id] = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('path')].map((path) => path.getBBox());
      return [Math.min(...boxes.map(({ x }) => x)) - 2, Math.max(...boxes.map(({ x, width }) => x + width)) + 2];
    });
  }
  await page.close();
}
/** The mark, and words that start `gap` after it: [text, x, baseline]. */
function lockup(id, words, gap = 15) {
  const [from, to] = edges[id];
  const start = to - from + gap;
  const width = Math.ceil(start + Math.max(...words.map(([text, x]) => x + text.w)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 64">\n  <g transform="translate(${(-from).toFixed(2)} 0)" ${LINE}>\n    ${inner(file(id))}\n  </g>\n${words.map(([text, x, y]) => `  <path transform="translate(${(start + x).toFixed(2)} ${y})" fill="currentColor" d="${text.d}"/>`).join('\n')}\n</svg>\n`;
}
const short = (id) => lockup(id, [[letters.name, 0, 47.5]]);
const oneLine = (id) => lockup(id, [[letters.name, 0, 47.5], [letters.line, letters.name.w + 9, 47.5]]);
const twoLines = (id) => lockup(id, [[letters.name, 0, 33], [letters.rest, 1, 60]], 17);
/** The words on two lines, centred, to go under the mark. */
const scale = 1.3;
const words = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(letters.rest.w * scale)} 74" fill="currentColor"><path transform="translate(${((letters.rest.w * scale - letters.name.w) / 2).toFixed(2)} 31)" d="${letters.name.d}"/><path transform="translate(0 69) scale(${scale})" d="${letters.rest.d}"/></svg>`;
/** On a phone: white on black, to the edges, because the phone cuts the corners. */
const phoneIcon = (id) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 104">\n  <rect width="104" height="104" fill="#0a0a0a"/>\n  <g transform="translate(20 20)" ${LINE.replace('currentColor', '#fff')}>\n    ${inner(file(id)).replaceAll('currentColor', '#fff')}\n  </g>\n</svg>\n`;
for (const id of IDS) {
  writeFileSync(join(here, 'lockup', `${id}.svg`), short(id));
  writeFileSync(join(here, 'lockup', `${id}-una-riga.svg`), oneLine(id));
  writeFileSync(join(here, 'lockup', `${id}-due-righe.svg`), twoLines(id));
  writeFileSync(join(here, 'marks', `${id}-telefono.svg`), phoneIcon(id));
}

// --- The sheet.
const image = (src, height, alt = '') => `<img src="${src}" height="${height}" alt="${alt}">`;
const cell = (id, name, text) => `<div class="sketch${id.length === 1 ? ' old' : ''}"><b>${name}</b>${image(mark(id), 168)}${image(uri(short(id)), 44, 'Imprinta')}<div class="sizes">${image(mark(id), 32)}${image(mark(id, INK.light, true), 16)}</div><p>${text}</p></div>`;
const row = (number) => `<div class="row">${cell(number, `${number}, quarto giro`, 'Com’era.')}${MARKS.filter(({ id }) => id[0] === number).map(({ id, text }) => cell(id, id, text)).join('')}</div>`;
const full = `<div class="full">${IDS.map((id) => `<div><b>${id}</b>${image(uri(oneLine(id)), 30, NAME)}${image(uri(twoLines(id)), 64, NAME)}</div>`).join('')}</div>`;
const band = (color, ground) => `<div class="band" style="background:${ground}">${IDS.map((id) => `<div>${image(mark(id, color), 72)}${image(uri(short(id), color), 30)}${image(mark(id, color, true), 16)}</div>`).join('')}</div>`;
writeFileSync(join(here, 'schizzi.html'), `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Logo di Imprinta: 7 e 8</title><link rel="icon" href="data:,"><style>
*{box-sizing:border-box}body{margin:0;background:#fff;color:#111;font:15px/1.45 ${SANS}}img{display:block;flex:none;max-width:100%}b{justify-self:start;font-weight:500;color:#767676}
.sheet{max-width:1500px;margin:0 auto;padding:60px 56px 72px;display:grid;gap:76px}.row{display:grid;grid-template-columns:repeat(4,1fr);gap:24px}
.sketch{display:grid;justify-items:center;align-content:start}.sketch>img:first-of-type{margin:12px 0 42px}.old{border-right:1px solid #e4e4e4}.sizes{display:flex;align-items:center;gap:24px;height:32px;margin:34px 0 24px}p{margin:0;max-width:250px;text-align:center;text-wrap:balance;color:#555}
.full{display:grid;grid-template-columns:repeat(3,1fr);gap:56px 40px;border-top:1px solid #e4e4e4;padding-top:48px}.full div{display:grid;justify-items:start;gap:24px}
.band{display:grid;grid-template-columns:repeat(6,1fr);gap:16px;padding:52px max(40px,calc(50% - 710px))}.band div{display:grid;justify-items:center;gap:28px}
@media(max-width:1000px){.row{grid-template-columns:repeat(2,1fr)}.old{border:0}.full{grid-template-columns:1fr}.band{grid-template-columns:repeat(3,1fr)}}
</style></head><body><div class="sheet">${row('7')}${row('8')}${full}</div>
${band(INK.dark, INK.light)}${band('#155e63', '#ffffff')}${band('#5cc0bd', INK.light)}${band('#c4267c', '#ffffff')}${band('#ff8cc6', INK.light)}</body></html>
`);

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


async function raster(id, size, ground, color) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:${ground}"><img src="${mark(id, color, size === 16)}" width="${size}" height="${size}" style="display:block">`);
  await page.locator('img').evaluate((element) => element.decode());
  const shot = await page.screenshot();
  await page.close();
  return png(shot);
}

// --- The image for shared links.
const links = {};
for (const id of IDS) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<body style="margin:0;width:1200px;height:630px;box-sizing:border-box;padding:0 100px;background:#0a0a0a;font-family:${SANS};display:flex;flex-direction:column;justify-content:center;gap:72px"><img src="${uri(twoLines(id), '#fafafa')}" style="height:216px;align-self:flex-start"><div style="font-size:34px;line-height:1.3;color:#c8c8c8">${LEAD}</div>`);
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
const tabs = (id, theme) => `<div class="tabs ${theme}">${tab(neutral('#3a7d44', true), 'Posta in arrivo')}${tab(mark(id, INK[theme], true), NAME, true)}${tab(neutral('#8a8f98'), 'Redazione')}${tab(mark(id, INK[theme], true), NAME)}${tab(neutral('#b5543c', true), 'Archivio foto')}</div>`;
const APPS = [['Foto', '#7f9c8b'], ['Note', '#c9a46a'], ['Mappe', '#8d93a8'], ['Musica', '#b07f78'], ['Meteo', '#6d8fa3'], ['Posta', '#a5a58d'], ['Orologio', '#94859c']];
const phone = (id, theme) => {
  const cells = APPS.map(([text, fill]) => `<div class="app"><i style="background:${fill}"></i><span>${text}</span></div>`);
  cells.splice(5, 0, `<div class="app"><img src="${uri(phoneIcon(id))}" alt=""><span>Imprinta</span></div>`);
  return `<div class="phone ${theme}">${cells.join('')}</div>`;
};
const chat = (id, theme) => `<div class="chat ${theme}"><div class="bubble"><img src="${links[id]}" alt=""><b>${NAME}</b><small>${LEAD}</small></div><div class="bubble text">Per controllare le foto prima di pubblicarle.</div></div>`;
const GROUNDS = [['#ffffff', INK.light], ['#dee1e6', INK.light], ['#202124', INK.dark]];
const pixels = async (id, size) => (await Promise.all(GROUNDS.map(async ([ground, color]) => {
  const image = await raster(id, size, ground, color);
  return `<figure style="background:${ground}"><img class="crisp" src="${image}" width="128" height="128" alt=""><img src="${image}" width="${size}" height="${size}" alt=""></figure>`;
}))).join('');


const section = async ({ id, text }) => `<section id="s${id}"><h2>${id}</h2><p class="idea">${text}</p>
  <h3>Nell’intestazione della pagina <small>copia di quella vera · segno a 24 px</small></h3>
  ${['light', 'dark'].map((theme) => frame('header', id, theme)).join('')}
  <h3>A 375 px di larghezza <small>segno e «Imprinta», perché il nome intero non ci sta</small></h3>
  <div class="narrows">${['light', 'dark'].map((theme) => frame('narrow', id, theme)).join('')}</div>
  <h3>Nell’apertura della pagina <small>segno a 72 px</small></h3>
  ${pair((theme) => frame('opening', id, theme))}
  <h3>Nella scheda del browser <small>16 px, misura reale</small></h3>
  ${pair((theme) => tabs(id, theme))}
  <h3>Pixel veri, ingranditi <small>resa a 16 px (×8) e a 32 px (×4), ciascuna accanto alla misura reale</small></h3>
  <div class="pair"><div class="pixels">${await pixels(id, 16)}</div><div class="pixels">${await pixels(id, 32)}</div></div>
  <h3>Sul telefono <small>icona da 180 px: nella schermata e intera</small></h3>
  ${pair((theme) => `<div class="phones ${theme}">${phone(id, theme)}<img class="icon180" src="${uri(phoneIcon(id))}" width="180" height="180" alt=""></div>`)}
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
const HEADER = ${script({ header: byMark((id, color) => uri(oneLine(id), color)), narrow: byMark((id, color) => uri(short(id), color)) })};
const MARK = ${script(byMark((id, color) => mark(id, color)))};
const WORDS = ${script(both((color) => uri(words, color)))};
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
    add(MARK[id][theme], 'width:72px;height:72px;margin:0 auto 24px', '');
    add(WORDS[theme], 'width:330px;max-width:100%;margin:0 auto 8px', ${script(NAME)});
  } else {
    add(HEADER[kind][id][theme], 'height:24px;width:auto;max-width:none', kind === 'header' ? ${script(NAME)} : 'Imprinta');
  }
  frame.srcdoc = '<!doctype html>' + page.documentElement.outerHTML;
}`;

const sections = [];
for (const one of MARKS) sections.push(await section(one));
writeFileSync(join(here, 'nella-pagina.html'), `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Logo di Imprinta: 7 e 8 nella pagina</title>
<link rel="icon" href="data:,"><style>${style}</style></head><body>
<h1>Logo di Imprinta: 7 e 8 nella pagina</h1><p style="margin:0">I 16 px sono a misura reale con lo zoom del browser al 100%.</p>
${sections.join('\n')}
<script>${filler}</script></body></html>
`);

// --- The PNGs, from the pages themselves opened as files, with the network off.
const context = await browser.newContext({ viewport: { width: 1500, height: 1000 }, offline: true });
const page = await context.newPage();
page.on('console', (message) => console.log('console:', message.text()));
page.on('pageerror', (error) => console.log('error:', error.message));
page.on('request', (request) => /^(data|file|about|blob):/.test(request.url()) || console.log('REQUEST', request.url()));
await page.goto(`file://${join(here, 'schizzi.html')}`);
await page.screenshot({ path: join(here, 'schizzi.png'), fullPage: true });
await page.goto(`file://${join(here, 'nella-pagina.html')}`);
await page.waitForTimeout(1000);
for (const id of IDS) await page.locator(`#s${id}`).screenshot({ path: join(here, `nella-pagina-${id}.png`) });
await browser.close();
