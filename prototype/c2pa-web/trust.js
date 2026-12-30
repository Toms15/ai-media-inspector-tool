// The settings files both sides read: the plugin's offline ones, plus one trust list each. node trust.js <out> <name>=<manifest pem>[,<tsa pem>[,<cfg>[,<allowed pem>]]]...
import { readFileSync, writeFileSync } from 'node:fs';
import { Context } from '@contentauth/c2pa-utilities';
const [out, ...lists] = process.argv.slice(2);
const offline = JSON.parse(readFileSync('offline-settings.json', 'utf8'));
const text = (path) => (path ? readFileSync(path, 'utf8') : undefined);
for (const item of ['none=', ...lists]) {
  const [name, paths] = item.split('=');
  const [ca, tsa, cfg, allowed] = paths.split(',').map(text);
  const settings = { ...offline, ...(ca && { trust: { trustAnchors: ca, ...(cfg && { trustConfig: cfg }), ...(allowed && { allowedList: allowed }) } }), ...(tsa && { tsaTrust: { trustAnchors: tsa } }) };
  // The SDK drops a `trust.anchors` already in the form c2patool reads, without a word: each side gets its own.
  writeFileSync(`${out}/sdk-${name}.json`, JSON.stringify(settings));
  writeFileSync(`${out}/settings-${name}.json`, await new Context(settings).toJson());
}
