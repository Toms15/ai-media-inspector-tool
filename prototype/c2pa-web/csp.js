// Which lines of the page's policy each way of loading needs: the page's own, then one more at a time, then the full set less one.
import { BROWSERS, check, launch, open, serve, within } from './lib.js';
const IMAGE = process.argv[2];
const NEEDS = {
  fetch: ['wasm', 'connect', 'blob', 'tt'],
  inline: ['wasm', 'blob', 'tt'],
  hosted: ['wasm', 'connect', 'file', 'tt'],
  direct: ['wasm'],
};
await Promise.all(BROWSERS.map(async (name) => {
  const browser = await launch(name);
  const lines = [`## ${name} ${browser.version()}`];
  for (const [mode, all] of Object.entries(NEEDS)) {
    const server = await serve({ tls: mode === 'hosted' });
    const sets = [[], ...all.map((_, i) => all.slice(0, i + 1)), ...(all.length > 1 ? all.slice(0, -1).map((left) => all.filter((x) => x !== left)) : [])];
    for (const names of sets) {
      const errors = [];
      const page = await open(browser, server, names, { errors });
      const before = server.requests.length;
      let outcome;
      try {
        await within(page.evaluate((m) => proto.start(m), mode), 6000);
        const { report, error } = await within(check(page, IMAGE), 6000);
        outcome = error ? `FAILS ${error}` : `works, ${report.validation_state}`;
      } catch (error) {
        const violations = await page.evaluate(() => proto.violations).catch(() => []);
        outcome = `FAILS ${violations.join('; ') || String(error.message).split('\n')[0].slice(0, 160)} | ${errors[0]?.slice(0, 130) ?? ''}`;
      }
      lines.push(`${mode} [${names.join(' + ')}] ${outcome}${names.length === all.length ? ` | after load asked: ${server.requests.slice(before).join(' ')}` : ''}`);
      await page.context().close();
    }
    server.close();
  }
  await browser.close();
  console.log(lines.join('\n'));
}));
