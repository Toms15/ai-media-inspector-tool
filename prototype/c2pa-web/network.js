// What the SDK asks of the network for files that name addresses. node network.js <image>...
// Everything but this page's own server goes to a proxy that writes it down and refuses it.
import { BROWSERS, OFFLINE, check, launch, open, recordingProxy, serve } from './lib.js';
const files = process.argv.slice(2);
const ONLINE = { verify: { remoteManifestFetch: true, ocspFetch: true, ocspFetchShouldOverride: true } };
const CASES = [
  ['inline, fetches on, policy lets everything out (control)', 'inline', ['wasm', 'blob', 'tt', 'connect-any'], ONLINE],
  ['inline, SDK defaults, policy lets everything out', 'inline', ['wasm', 'blob', 'tt', 'connect-any'], {}],
  ['inline, fetches off, policy lets everything out', 'inline', ['wasm', 'blob', 'tt', 'connect-any'], OFFLINE],
  ["inline, fetches on, connect-src 'none'", 'inline', ['wasm', 'blob', 'tt'], ONLINE],
  ["direct, fetches on, connect-src 'none'", 'direct', ['wasm'], { verify: { remote_manifest_fetch: true, ocsp_fetch: true, ocsp_fetch_should_override: true } }],
  ["fetch, fetches on, connect-src 'self'", 'fetch', ['wasm', 'connect', 'blob', 'tt'], ONLINE],
  ["worker from a file, fetches on, connect-src 'self'", 'hosted', ['wasm', 'connect', 'file', 'tt'], ONLINE],
  ["worker from a file, fetches off, connect-src 'self'", 'hosted', ['wasm', 'connect', 'file', 'tt'], OFFLINE],
];
await Promise.all(BROWSERS.map(async (name) => {
  const lines = [`## ${name}`];
  for (const [title, mode, names, settings] of CASES) {
    const server = await serve({ tls: mode === 'hosted' });
    const proxy = await recordingProxy();
    const browser = await launch(name, proxy);
    const page = await open(browser, server, names);
    await page.waitForTimeout(300);
    const own = proxy.asked.length; // The browser's own, before any file.
    await page.evaluate((m) => proto.start(m), mode);
    const loaded = server.requests.length;
    for (const file of files) await check(page, file, settings);
    await page.waitForTimeout(300);
    const asked = proxy.asked.slice(own);
    lines.push(`${title}: ${asked.length} outside, ${server.requests.length - loaded} to the page's site${asked.length ? `: ${[...new Set(asked)].join(', ').slice(0, 420)}` : ''}`);
    await browser.close(); server.close(); proxy.close();
  }
  console.log(lines.join('\n'));
}));
