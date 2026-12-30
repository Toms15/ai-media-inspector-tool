// Damaged copies of signed files, in Node, for up to 40 s: does the SDK answer, how slowly, and does it live on? node fuzz.js <image>...
// Not a security review: random damage finds what is easy to find.
import { readFileSync } from 'node:fs';
import { initSync, WasmReader } from '@contentauth/c2pa-wasm';
import { typeOf } from './lib.js';
import { stateOf } from './state.js';
initSync({ module: readFileSync('node_modules/@contentauth/c2pa-wasm/pkg/c2pa_bg.wasm') });
const settings = readFileSync('offline-settings.json', 'utf8');
const sources = process.argv.slice(2).map((path) => ({ bytes: readFileSync(path), type: typeOf(path) }));
let seed = 14;
const random = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor((seed / 2 ** 32) * n); };
const seen = {}; let slowest = 0, total = 0, traps = 0;
const end = performance.now() + 40_000;
while (performance.now() < end) {
  const { bytes, type } = sources[total % sources.length];
  let copy = Buffer.from(bytes);
  for (let i = 0; i <= random(6); i++) copy[random(Math.min(copy.length, 60_000))] = random(256);
  if (random(8) === 0) copy = copy.subarray(0, random(copy.length));
  const from = performance.now();
  let outcome;
  try { const r = await WasmReader.fromBytes(type, copy, settings); outcome = stateOf(JSON.parse(r.json())).state; r.free(); }
  catch (error) { outcome = 'refused'; if (error instanceof WebAssembly.RuntimeError || /unreachable|panick/.test(String(error))) { traps++; outcome = 'TRAP'; console.log(String(error).slice(0, 200)); } }
  slowest = Math.max(slowest, performance.now() - from); total++;
  seen[outcome] = (seen[outcome] ?? 0) + 1;
}
const r = await WasmReader.fromBytes(sources[0].type, sources[0].bytes, settings);
console.log(total, 'damaged files', seen, 'traps', traps, 'slowest ms', slowest.toFixed(0), '| a sound file after them:', stateOf(JSON.parse(r.json())).state);
