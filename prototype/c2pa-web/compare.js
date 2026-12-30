// The Signature state from c2patool and from the SDK, on the same files with the same settings.
// node compare.js <c2patool> <folder with one settings-<trust>.json per trust list> <image folder>...
import { execFile } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BROWSERS, check, launch, open, recordingProxy, serve, typeOf } from './lib.js';
import { stateOf } from './state.js';

const [tool, trustFolder, ...folders] = process.argv.slice(2);
const files = folders.flatMap((folder) => readdirSync(folder, { recursive: true }).map((f) => join(folder, f))).filter((f) => typeOf(f)).sort();
const trusts = readdirSync(trustFolder).filter((f) => /^settings-.*\.json$/.test(f)).map((f) => f.slice(9, -5));
const settingsOf = (trust) => join(trustFolder, `settings-${trust}.json`);

function runTool(file, trust) {
  return new Promise((done) => {
    // No network for the process at all, whatever the settings say.
    execFile('/usr/bin/sandbox-exec', ['-p', '(version 1)(allow default)(deny network*)', tool, file, '--settings', settingsOf(trust)],
      { env: { PATH: '/usr/bin:/bin', LC_ALL: 'C' }, timeout: 10_000, maxBuffer: 8 * 2 ** 20 }, (error, stdout, stderr) => {
        if (error) return done({ state: 'not_verified', failures: [], error: stderr.trim().split('\n')[0] || String(error.signal ?? error.code) });
        done(stateOf(JSON.parse(stdout)));
      });
  });
}

const tools = {};
const jobs = trusts.flatMap((trust) => files.map((file) => [trust, file]));
async function toolWorker() {
  for (let job = jobs.shift(); job; job = jobs.shift()) tools[job.join('\t')] = await runTool(job[1], job[0]);
}

const sdk = {};
async function inBrowser(name) {
  const server = await serve();
  const proxy = await recordingProxy();
  const browser = await launch(name, proxy);
  const page = await open(browser, server, ['wasm', 'blob', 'tt']);
  await page.evaluate(() => proto.start('inline'));
  sdk[name] = {};
  for (const trust of trusts) {
    const settings = JSON.parse(readFileSync(join(trustFolder, `sdk-${trust}.json`), "utf8"));
    for (const file of files) {
      const { report, error } = await check(page, file, settings);
      sdk[name][`${trust}\t${file}`] = { ...stateOf(report), ...(error && { error }) };
    }
  }
  await browser.close(); server.close(); proxy.close();
}

await Promise.all([toolWorker(), toolWorker(), toolWorker(), ...BROWSERS.map(inBrowser)]);

mkdirSync('results', { recursive: true });
writeFileSync('results/compare.json', JSON.stringify({ tools, sdk }, null, 1));
for (const trust of trusts) {
  const counts = {};
  for (const file of files) { const s = tools[`${trust}\t${file}`].state; counts[s] = (counts[s] ?? 0) + 1; }
  console.log(`trust ${trust}: ${files.length} files, c2patool:`, counts);
}
let different = 0;
for (const name of BROWSERS) for (const [key, mine] of Object.entries(sdk[name])) {
  const theirs = tools[key];
  if (mine.state !== theirs.state || mine.failures.join() !== theirs.failures.join()) { different++; console.log('DIFFERENT', name, key, theirs, mine); }
}
console.log(`${different} differences in ${Object.keys(tools).length * BROWSERS.length} comparisons`);
const errors = {};
for (const [key, { error }] of Object.entries(sdk[BROWSERS[0]])) if (error) { const both = `sdk: ${error.slice(0, 90)} | c2patool: ${(tools[key].error ?? '-').slice(0, 90)}`; errors[both] = (errors[both] ?? 0) + 1; }
console.log(errors);
