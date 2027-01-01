/*
 * Makes the lockups, confronto.html and the PNGs of the second round, from marks/*.svg and lettere.json.
 * From the root of the repo, with Node 24:
 *   npm run build -w packages/web && node packages/web/prototype/logo/giro-2/make.mjs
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
  { id: 'd', title: 'Dentro e fuori', idea: 'Un solo cerchio a cavallo di un bordo: fuori è pieno, dentro è vuoto. La forma e la sua impronta sono la stessa cosa.' },
  { id: 'e', title: 'Quel che resta', idea: 'Due blocchi, e in mezzo un cerchio che nessuno ha disegnato: si vede solo dalla traccia che ha lasciato.' },
  { id: 'f', title: 'La stessa metà', idea: 'Un semicerchio grande e, dall’altra parte della stessa linea, uno piccolo: un’origine e la traccia che ne resta.' },
  { id: 'g', title: 'Girata', idea: 'Una forma, e dentro la stessa forma girata di un quarto: il pieno e il vuoto sono gemelli.' },
  { id: 'h', title: 'Spinta', idea: 'Un quadrato premuto in un angolo: l’arco che rientra da una parte esce uguale dall’altra.' },
];

// --- Drawings. Every SVG is one colour, `currentColor`.
const inner = (id) => readFileSync(join(here, 'marks', `${id}.svg`), 'utf8').replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim();
const letters = JSON.parse(readFileSync(join(here, 'lettere.json'), 'utf8'));
const svg = (width, height, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" fill="currentColor">\n${body}\n</svg>\n`;
const at = (x, y, text, scale = 1) => `  <path transform="translate(${x} ${y})${scale === 1 ? '' : ` scale(${scale})`}" d="${text.d}"/>`;
const GAP = 17;
/** F is narrower than its square: beside the name it starts from its own edge. */
const TRIM = { f: 8 };
const beside = (id, width, height, body) => svg(width, height, `  <g transform="translate(${-(TRIM[id] ?? 0)} 0)">\n${inner(id)}\n${body}\n  </g>`).replace(`0 0 ${width}`, `0 0 ${width - (TRIM[id] ?? 0)}`);
/** The name over the rest of it, as high as the mark. */
const stacked = (id, name = letters.name) => beside(id, Math.ceil(64 + GAP + Math.max(name.w, letters.sub.w)), 67, `${at(64 + GAP, 35, name)}\n${at(64 + GAP + 2.6, 63, letters.sub)}`);
/** All on one line, for the header. */
const line = (id) => beside(id, Math.ceil(64 + 15 + letters.name.w + 13 + letters.dash.w), 64, `${at(79, 49, letters.name)}\n${at(79 + letters.name.w + 13, 49, letters.dash)}`);
/** The words alone, centred, to go under the mark. */
const words = svg(Math.ceil(letters.name.w), 67, `${at(0, 35, letters.name)}\n${at(((letters.name.w - letters.sub.w * 1.12) / 2).toFixed(2), 63, letters.sub, 1.12)}`);
/** On a phone: white on black, to the edges, because the phone cuts the corners. */
const phoneIcon = (id) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 112 112">\n  <rect width="112" height="112" fill="#0a0a0a"/>\n  <g fill="#fff" transform="translate(24 24)">\n${inner(id)}\n  </g>\n</svg>\n`;
for (const { id } of MARKS) {
  writeFileSync(join(here, 'lockup', `${id}.svg`), stacked(id));
  writeFileSync(join(here, 'lockup', `${id}-riga.svg`), line(id));
  writeFileSync(join(here, 'marks', `${id}-telefono.svg`), phoneIcon(id));
}
const uri = (text, color = '#0a0a0a') => `data:image/svg+xml,${encodeURIComponent(text.replaceAll('currentColor', color))}`;
const mark = (id, color) => uri(svg(64, 64, inner(id)), color);
const png = (buffer) => `data:image/png;base64,${buffer.toString('base64')}`;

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

async function raster(id, size, ground, color) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:${ground}"><img src="${mark(id, color)}" width="${size}" height="${size}" style="display:block">`);
  await page.locator('img').evaluate((image) => image.decode());
  const shot = await page.screenshot();
  await page.close();
  return png(shot);
}

// --- The image for shared links.
const links = {};
for (const { id } of MARKS) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(`<body style="margin:0;width:1200px;height:630px;box-sizing:border-box;padding:0 90px;background:#0a0a0a;color:#fafafa;font-family:${SANS};display:flex;flex-direction:column;justify-content:center;gap:64px"><img src="${uri(stacked(id), '#fafafa')}" style="width:100%"><div style="font-size:36px;line-height:1.3;color:#c8c8c8">${LEAD}</div>`);
  await page.locator('img').evaluate((image) => image.decode());
  links[id] = png(await page.screenshot({ path: join(here, `link-${id}.png`) }));
  await page.close();
}

// --- Parts of the comparison page.
const script = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
const pair = (make) => `<div class="pair">${make('light')}${make('dark')}</div>`;
const frame = (kind, id, theme) => `<iframe class="${kind}" data-kind="${kind}" data-id="${id}" data-theme="${theme}" title="${kind} ${id} ${theme}"></iframe>`;
const neutral = (fill, round) => uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect x="1" y="1" width="14" height="14" rx="${round ? 7 : 3}" fill="${fill}"/></svg>`);
const tab = (icon, text, active) => `<div class="tab${active ? ' on' : ''}"><img src="${icon}" width="16" height="16" alt=""><span>${text}</span></div>`;
const tabs = (id, theme) => `<div class="tabs ${theme}">${tab(neutral('#3a7d44', true), 'Posta in arrivo')}${tab(mark(id, INK[theme]), NAME, true)}${tab(neutral('#8a8f98'), 'Redazione')}${tab(mark(id, INK[theme]), NAME)}${tab(neutral('#b5543c', true), 'Archivio foto')}</div>`;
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

const card = ({ id, title }) => `<div class="card"><h2>${id.toUpperCase()} · ${title}</h2>${['light', 'dark'].map((theme) => `<div class="cell ${theme}"><img class="big" src="${mark(id, INK[theme])}" alt=""><img class="lockup" src="${uri(stacked(id), INK[theme])}" alt="${NAME}"></div>${tabs(id, theme)}`).join('')}</div>`;
const TYPE = [['name', 'Archivo, nero e largo (scelto)'], ['mona', 'Mona Sans, nero e largo'], ['unbounded', 'Unbounded, extra nero']];
const BEST = 'd';

const section = async ({ id, title, idea }) => `<section id="${id}"><h2>${id.toUpperCase()} · ${title}</h2><p class="idea">${idea}</p>
  ${pair((theme) => `<div class="large ${theme}"><img src="${mark(id, INK[theme])}" width="150" alt=""><img src="${uri(stacked(id), INK[theme])}" width="380" alt="${NAME}"></div>`)}
  <h3>Nell’intestazione della pagina <small>copia di quella vera · segno a 24 px, nome disegnato su una riga</small></h3>
  ${['light', 'dark'].map((theme) => frame('header', id, theme)).join('')}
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
iframe{display:block;width:100%;border:1px solid #ccc;border-radius:8px;background:#fff}iframe.header{height:96px;margin-bottom:12px}iframe.opening{height:620px}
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
const byMark = (make) => Object.fromEntries(MARKS.map(({ id }) => [id, { light: make(id, INK.light), dark: make(id, INK.dark) }]));
const filler = `
const REAL = ${script(real)};
const LINE = ${script(byMark((id, color) => uri(line(id), color)))};
const MARK = ${script(byMark(mark))};
const WORDS = ${script({ light: uri(words, INK.light), dark: uri(words, INK.dark) })};
for (const frame of document.querySelectorAll('iframe')) {
  const { kind, id, theme } = frame.dataset;
  const page = new DOMParser().parseFromString('<!doctype html><html lang="it"><head></head><body></body></html>', 'text/html');
  page.documentElement.dataset.theme = theme;
  page.head.appendChild(page.createElement('style')).textContent = REAL.css + ' body{overflow:hidden} a,button{pointer-events:none}';
  page.body.innerHTML = kind === 'header' ? REAL.header : REAL.opening;
  const name = page.querySelector('h1');
  const add = (src, css, alt) => { const one = page.createElement('img'); one.src = src; one.alt = alt; one.style.cssText = css; name.append(one); };
  name.textContent = '';
  if (kind === 'header') {
    add(LINE[id][theme], 'height:24px;width:auto;max-width:none', ${script(NAME)});
  } else {
    name.style.paddingTop = '0';
    add(MARK[id][theme], 'width:72px;height:72px;margin:0 auto 26px', '');
    add(WORDS[theme], 'width:400px;max-width:100%;margin:0 auto 8px', ${script(NAME)});
  }
  frame.srcdoc = '<!doctype html>' + page.documentElement.outerHTML;
}`;

const sections = [];
for (const one of MARKS) sections.push(await section(one));
writeFileSync(join(here, 'confronto.html'), `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Logo di Imprinta: secondo giro</title>
<link rel="icon" href="data:,"><style>${style}</style></head><body>
<h1>Logo di Imprinta: secondo giro</h1><p style="margin:0">Cinque segni astratti, in bianco e nero. I 16 px sono a misura reale con lo zoom del browser al 100%.</p>
<div class="first">${MARKS.map(card).join('')}</div>
<h3>Il carattere del nome <small>tre prove sullo stesso segno</small></h3>
<div class="type">${TYPE.map(([key, text]) => `<figure><img src="${uri(stacked(BEST, letters[key]))}" alt=""><figcaption>${text}</figcaption></figure>`).join('')}</div>
${sections.join('\n')}
<script>${filler}</script></body></html>
`);

// --- The sheets, from the page itself opened as a file, with the network off.
const context = await browser.newContext({ viewport: { width: 1536, height: 1000 }, offline: true });
const page = await context.newPage();
page.on('console', (message) => console.log('console:', message.text()));
page.on('pageerror', (error) => console.log('error:', error.message));
page.on('request', (request) => /^(data|file|about|blob):/.test(request.url()) || console.log('REQUEST', request.url()));
await page.goto(`file://${join(here, 'confronto.html')}`);
await page.waitForTimeout(1000);
await page.locator('.first').screenshot({ path: join(here, 'confronto.png') });
await page.locator('.type').screenshot({ path: join(here, 'carattere.png') });
for (const { id } of MARKS) await page.locator(`#${id}`).screenshot({ path: join(here, `segno-${id}.png`) });
await browser.close();
