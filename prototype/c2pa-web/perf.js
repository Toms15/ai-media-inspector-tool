// Time and memory. node perf.js <small image> <2 MB> <10 MB> <40 MB>. One browser at a time, a new one for each run.
// Memory is the resident size of every process of that browser, from ps, above what it was with the page loaded.
import { execFileSync } from 'node:child_process';
import { BROWSERS, OFFLINE, launch, open, serve } from './lib.js';
const files = process.argv.slice(2);
const RUNS = Number(process.env.RUNS ?? 3);
const MODES = { fetch: ['wasm', 'connect', 'blob', 'tt'], inline: ['wasm', 'blob', 'tt'], direct: ['wasm'] };
/** Only our browser: the children of this process, and WebKit's helpers, which launchd starts, when they are new. */
function processes(name, before = new Set()) {
  const all = execFileSync('ps', ['-axo', 'pid=,ppid=,rss=,command='], { encoding: 'utf8' }).trim().split('\n').map((l) => /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(l)).map(([, pid, parent, rss, command]) => ({ pid: +pid, parent: +parent, rss: +rss, command }));
  const ours = new Set([process.pid]);
  for (let size = 0; size !== ours.size;) { size = ours.size; for (const p of all) if (ours.has(p.parent)) ours.add(p.pid); }
  return all.filter((p) => p.pid !== process.pid && p.command.includes('ms-playwright') && (ours.has(p.pid) || (name === 'webkit' && p.parent === 1 && p.command.includes('ms-playwright/webkit') && !before.has(p.pid))));
}
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const show = (list, digits = 0) => `${median(list).toFixed(digits)} (${Math.min(...list).toFixed(digits)}-${Math.max(...list).toFixed(digits)})`;

for (const name of BROWSERS) for (const [mode, names] of Object.entries(MODES)) {
  const seen = { start: [], first: [], small: [], '2 MB': [], '10 MB': [], '40 MB': [], 'MB after start': [], 'MB after 10 MB file': [], 'MB after 40 MB file': [] };
  for (let run = 0; run < RUNS; run++) {
    const before = new Set((name === 'webkit' ? processes(name) : []).map((p) => p.pid));
    const memory = () => processes(name, before).reduce((sum, p) => sum + p.rss, 0) / 1024;
    const server = await serve();
    const browser = await launch(name);
    const page = await open(browser, server, names);
    await page.setInputFiles('input', files);
    await page.waitForTimeout(1200);
    const base = memory();
    const pick = (i) => page.evaluate(([n, s]) => proto.checkPicked(n, s), [i, OFFLINE]).then(({ ms, state }) => { if (state !== 'Valid') throw new Error(state); return ms; });
    seen.start.push(await page.evaluate((m) => proto.start(m), mode));
    seen.first.push(await pick(0));
    seen['MB after start'].push(memory() - base);
    const small = [];
    for (let i = 0; i < 20; i++) small.push(await pick(0));
    seen.small.push(median(small));
    seen['2 MB'].push(median([await pick(1), await pick(1), await pick(1)]));
    seen['10 MB'].push(median([await pick(2), await pick(2), await pick(2)]));
    seen['MB after 10 MB file'].push(memory() - base);
    seen['40 MB'].push(await pick(3));
    seen['MB after 40 MB file'].push(memory() - base);
    await browser.close(); server.close();
  }
  console.log(`${name} ${mode}: ${Object.entries(seen).map(([what, list]) => `${what} ${show(list)}`).join(' | ')}`);
}
