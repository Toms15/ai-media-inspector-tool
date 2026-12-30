// Shared by the scripts: a server on this computer, the policy, a proxy that refuses and writes down everything else.
import { createServer } from 'node:http';
import { createServer as createTlsServer } from 'node:https';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import * as playwright from 'playwright';

export const BROWSERS = (process.env.BROWSERS ?? 'chromium,firefox,webkit').split(',');

/** The policy of the published page, read from it. */
export const PAGE_POLICY = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(readFileSync('../../packages/web/index.html', 'utf8'))[1];

/** Each loosening is one line of the policy. */
export const LOOSER = {
  wasm: ["script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'"],
  connect: ["connect-src 'none'", "connect-src 'self'"],
  'connect-any': ["connect-src 'none'", 'connect-src *'],
  blob: ["worker-src 'none'", 'worker-src blob:'],
  file: ["worker-src 'none'", "worker-src 'self'"],
  tt: ["trusted-types 'none'", 'trusted-types default'],
};

export function policy(names) {
  return names.reduce((csp, name) => {
    const [from, to] = LOOSER[name];
    if (!csp.includes(from)) throw new Error(`${from} not in the policy`);
    return csp.replace(from, to);
  }, PAGE_POLICY);
}

/** The plugin's settings for c2patool: every network fetch off. */
export const OFFLINE = JSON.parse(readFileSync('offline-settings.json', 'utf8'));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm' };

export async function serve({ tls = false } = {}) {
  const requests = [];
  const handler = (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    requests.push(url.pathname);
    const path = join('dist', normalize(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!existsSync(path) || !statSync(path).isFile()) return response.writeHead(404).end();
    let body = readFileSync(path);
    if (path.endsWith('.html')) {
      const names = (url.searchParams.get('csp') ?? '').split(' ').filter(Boolean);
      body = body.toString().replace('<!--CSP-->', `<meta http-equiv="Content-Security-Policy" content="${policy(names)}">`);
    }
    response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
  };
  const server = tls ? createTlsServer({ key: readFileSync('key.pem'), cert: readFileSync('cert.pem') }, handler) : createServer(handler);
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { requests, origin: `${tls ? 'https' : 'http'}://localhost:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } };
}

/** Whatever is not this server goes through here, is written down and refused: nothing leaves the computer. */
export async function recordingProxy() {
  const asked = [];
  const server = createServer((request, response) => {
    asked.push(`${request.method} ${request.url}`);
    response.writeHead(502, { 'access-control-allow-origin': '*' }).end();
  });
  server.on('connect', (request, socket) => {
    asked.push(`CONNECT ${request.url}`);
    socket.on('error', () => {});
    socket.end('HTTP/1.1 502 refused\r\n\r\n');
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { asked, url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } };
}

export async function launch(name, proxy) {
  return playwright[name].launch({ ...(proxy && { proxy: { server: proxy.url, bypass: 'localhost' } }) });
}

export async function open(browser, server, names, { errors = [] } = {}) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 220)));
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 220)));
  await page.goto(`${server.origin}/?csp=${encodeURIComponent(names.join(' '))}${names.includes('tt') ? '&tt' : ''}`);
  await page.waitForFunction(() => window.proto);
  return page;
}

export function typeOf(path) {
  return { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.heic': 'image/heic', '.heif': 'image/heif' }[extname(path).toLowerCase()];
}

export function check(page, path, settings = OFFLINE) {
  return page.evaluate(([data, type, s]) => proto.check(data, type, s), [readFileSync(path).toString('base64'), typeOf(path), settings]);
}

export function within(promise, ms) {
  let timer;
  return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`nothing after ${ms} ms`)), ms); })]).finally(() => clearTimeout(timer));
}
