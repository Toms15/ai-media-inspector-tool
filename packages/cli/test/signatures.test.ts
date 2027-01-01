import { chmod, mkdir, mkdtemp, readFile, readdir, stat, symlink, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { delimiter, join, relative, resolve } from 'node:path';
import { beforeAll, expect, test, vi } from 'vitest';
import { corpus, folderWith, imprinta, root } from './command.ts';
import { serve } from './network.ts';

/* The signatures, checked by a pretended c2patool: the real one is tried by hand. */

const AI = await readFile(new URL('png/c2pa-software-agent-openai.png', corpus));
const PARENT = await readFile(new URL('png/c2pa-ingredient-parent-of.png', corpus));
const CAMERA = await readFile(new URL('jpeg/c2pa-camera-capture.jpg', corpus));
/** An image for which the pretended program does what its last bytes say. */
const told = (image: Uint8Array, what: string) => Buffer.concat([image, Buffer.from(`>${what}`)]);

const SOUND = ['claimSignature.validated', 'claimSignature.insideValidity', 'assertion.dataHash.match'];
const UNTRUSTED = 'signingCredential.untrusted';
const report = (success: string[], failure: string[], ingredient: string[] = []) => {
  const codes = (list: string[]) => list.map((code) => ({ code, explanation: 'validated' }));
  const ingredientDeltas = [{ validationDeltas: { failure: codes(ingredient) } }];
  return { validation_state: 'Valid', validation_results: { activeManifest: { success: codes(success), failure: codes(failure) }, ingredientDeltas } };
};

const REPORTS = {
  sound: report(SOUND, [UNTRUSTED, 'cawg.identity.well-formed']),
  // Never "Valid": we give it no list of trusted signers.
  trusted: report([...SOUND, 'signingCredential.trusted'], []),
  ingredient: report(SOUND, [UNTRUSTED], [UNTRUSTED, 'assertion.hashedURI.mismatch']),
  changed: report(SOUND.slice(0, 2), [UNTRUSTED, 'assertion.dataHash.mismatch']),
  'part-changed': report(SOUND, [UNTRUSTED, 'assertion.hashedURI.mismatch']),
  expired: report(['assertion.dataHash.match'], [UNTRUSTED, 'signingCredential.expired']),
  'expired-changed': report([], [UNTRUSTED, 'signingCredential.expired', 'assertion.bmffHash.mismatch']),
  'expired-unknown': report(['assertion.dataHash.match'], ['signingCredential.expired', 'new.code']),
  'expired-no-match': report([], ['signingCredential.expired']),
  // The time stamp is confirmed, so the certificate had expired when it signed.
  'expired-dated': report(['assertion.dataHash.match', 'timeStamp.trusted'], ['signingCredential.expired']),
  'not-validated': report(['assertion.dataHash.match'], [UNTRUSTED]),
  'no-code': { validation_results: { activeManifest: { success: SOUND.map((code) => ({ code })), failure: [{}] } } },
  'no-results': { validation_state: 'Valid' },
  'many-items': { ...report(SOUND, [UNTRUSTED]), more: Array(70_000).fill(0) },
};

/** What it was started with, one line for each time. */
let log: string;
let tool: string;
let tools: string;

beforeAll(async () => {
  tools = await mkdtemp(join(root, 'tools-'));
  tool = join(tools, 'c2patool');
  log = join(tools, 'log');
  await writeFile(tool, `#!${process.execPath}
    const fs = require('node:fs');
    const args = process.argv.slice(2);
    if (args[0] === '--version') return console.log('c2patool 0.29.1');
    const [path, option, settings] = args;
    const mode = (path) => (fs.statSync(path).mode & 0o777).toString(8);
    const what = fs.readFileSync(path, 'latin1').split('>').at(-1);
    const { __CF_USER_TEXT_ENCODING, ...env } = process.env; // macOS adds it.
    fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ path, option, env, what, pid: process.pid, files: fs.readdirSync(require('node:path').dirname(settings)).length, settings: JSON.parse(fs.readFileSync(settings)), modes: [mode(path), mode(settings), mode(require('node:path').dirname(settings))] }) + '\\n');
    if (what === 'fails') process.exit(1);
    if (what === 'garbage') return console.log('\\u001b[2J not JSON');
    if (what === 'endless') return setInterval(() => process.stdout.write('['.repeat(1e6)), 1);
    if (what === 'edited') fs.appendFileSync(path, '>sound');
    if (what === 'resets') fs.writeFileSync(settings, '{}');
    if (what === 'leaves') {
      const left = require('node:child_process').spawn('/bin/sleep', ['60'], { stdio: 'ignore' });
      left.unref();
      fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ what: 'left', pid: left.pid }) + '\\n');
    }
    if (what === 'ctrl-c') process.kill(process.ppid, 'SIGINT');
    if (what === 'terminated') process.kill(process.ppid, 'SIGTERM');
    if (what === 'hangs') process.kill(process.ppid, 'SIGUSR2');
    if (['hangs', 'ctrl-c', 'terminated'].includes(what)) return setInterval(() => {}, 1000);
    console.log(JSON.stringify((${JSON.stringify(REPORTS)})[['edited', 'resets', 'leaves'].includes(what) ? 'sound' : what]));
  `);
  await chmod(tool, 0o755);
  await mkdir(join(tools, 'inside'));
  // Node itself would drop a `link/..` from the path of its script.
  await writeFile(join(tools, 'wrapper'), `#!/bin/sh\nexec '${tool}' "$@"\n`, { mode: 0o755 });
});

interface Started {
  readonly path: string;
  readonly what: string;
  readonly pid: number;
  readonly env: object;
  readonly option: string;
  readonly settings: object;
  readonly modes: string[];
  /** How many are in the folder of the settings, with them. */
  readonly files: number;
}
const started = async (what: string): Promise<Started[]> =>
  (await readFile(log, 'utf8').catch(() => '')).split('\n').filter(Boolean).map((line) => JSON.parse(line)).filter((entry) => entry.what === what);

/** Ends the limit of 10 seconds of the program that hangs when it says so, with a signal. The others keep theirs, however busy the computer is. */
const END_HANG = `
  const later = setTimeout;
  let endTime;
  globalThis.setTimeout = (work, time, ...rest) => {
    if (time === 10_000) endTime = work;
    return later(work, time, ...rest);
  };
  process.on('SIGUSR2', () => endTime());`;

/** Runs the command with a folder for temporary files that must be empty in the end. Its path is relative: c2patool starts in another folder, and must find our settings all the same. */
async function verify(folder: string, args: string[], { preload = '', locale = {} } = {}) {
  const TMPDIR = await mkdtemp(join(root, 'tmp-'));
  const result = await imprinta(folder, ['scan', '--verify-signatures', ...args], { preload, locale: { LC_ALL: 'en_US.UTF-8', TMPDIR: relative(folder, TMPDIR), C2PATOOL_SETTINGS: 'mine', RUST_LOG: 'trace', ...locale } });
  expect(await readdir(TMPDIR)).toEqual([]);
  return result;
}

test.concurrent('each answer gives its state and reason, and what cannot be relied on leaves the signature not verified', async () => {
  const answers = [...Object.keys(REPORTS), 'fails', 'garbage', 'endless', 'hangs', 'edited', 'leaves'];
  const folder = await folderWith({
    ...Object.fromEntries(answers.map((what) => [`${what}.png`, told(AI, what)])),
    'none.jpg': 'jpeg/xmp-generated.jpg',
    'online.jpg': 'jpeg/remote-reference.jpg',
  });

  const { code, stdout, stderr } = await verify(folder, ['--json', '--c2patool', tool, '.'], { preload: END_HANG });

  expect({ code, stderr }).toEqual({ code: 1, stderr: 'Signatures that could not be checked: 8\n' });
  const { files, c2patool_version } = JSON.parse(stdout);
  expect(c2patool_version).toBe('0.29.1');
  const states = files.map((file: Record<string, unknown>) => [file.path, `${file.status} ${file.signature_state} ${file.ingredient_failure} ${file.invalid_reason}`]);
  expect(Object.fromEntries(states)).toEqual({
    'sound.png': 'generated untrusted false null',
    'trusted.png': 'generated untrusted false null',
    'leaves.png': 'generated untrusted false null',
    'ingredient.png': 'generated untrusted true null',
    'changed.png': 'review invalid false changed',
    'part-changed.png': 'review invalid false changed',
    'expired.png': 'review invalid false expired',
    'expired-changed.png': 'review invalid false changed',
    'expired-unknown.png': 'review invalid false other',
    'expired-no-match.png': 'review invalid false other',
    'expired-dated.png': 'review invalid false other',
    'not-validated.png': 'review invalid false other',
    ...Object.fromEntries(['no-code', 'no-results', 'many-items', 'fails', 'garbage', 'endless', 'hangs', 'edited'].map((name) => [`${name}.png`, 'generated not_verified false null'])),
    'none.jpg': 'generated unsigned false null',
    'online.jpg': 'no_marker not_verified false null',
  });

  const [hung] = await started('hangs');
  expect(() => process.kill(hung?.pid ?? 0, 0)).toThrow('ESRCH');
  // What a wrapper started and left behind goes with it.
  const [left] = await started('left');
  await vi.waitFor(() => expect(() => process.kill(left?.pid ?? 0, 0)).toThrow('ESRCH'));
  // A full path, our settings, and nothing of the person's environment.
  expect(await started('sound')).toContainEqual({
    path: expect.stringMatching(/^\/.*\/sound\.png$/),
    what: 'sound',
    pid: expect.any(Number),
    files: 1,
    option: '--settings',
    env: { PATH: '/usr/bin:/bin', LC_ALL: 'C' },
    settings: {
      version: 1,
      core: { allowed_network_hosts: [], decode_identity_assertions: false },
      verify: { remote_manifest_fetch: false, ocsp_fetch: false, ocsp_fetch_should_override: false },
    },
    modes: [expect.any(String), '600', '700'],
  });
});

test.concurrent('the list says why under each image, and the counts come at the end', async () => {
  const folder = await folderWith({
    'photos/-a b\u001b.png': told(AI, 'changed'),
    'photos/expired.jpg': told(CAMERA, 'expired'),
    'photos/failed.jpg': told(CAMERA, 'fails'),
    'photos/ingredient.png': told(PARENT, 'ingredient'),
    'photos/sound.jpg': told(CAMERA, 'sound'),
    'plain/a.jpg': 'jpeg/no-metadata.jpg',
  });

  const [english, italian, nothing] = await Promise.all([
    verify(folder, ['--c2patool', tool, 'photos']),
    verify(folder, ['--c2patool', tool, 'photos'], { locale: { LC_ALL: 'it_IT.UTF-8' } }),
    verify(folder, ['--c2patool', tool, 'plain']),
  ]);

  expect(english).toMatchObject({ code: 1, stderr: '' });
  expect(english.stdout.split('\n\n')[0]).toBe(`\
Needs review        photos/-a b\uFFFD.png
                    Invalid signature: the file changed after it was signed.
Needs review        photos/expired.jpg
                    Invalid signature: the file does not appear changed, but the
                    certificate has expired and the date of the signature is not
                    confirmed.
No marker found     photos/failed.jpg
                    The signature could not be checked.
Needs review        photos/ingredient.png
                    The Content Credentials of an ingredient failed the
                    signature check. AI signals from ingredients give “Needs
                    review” at most.`);
  expect(english.stdout).toContain(`

Signatures, checked by c2patool 0.29.1, configured not to use the network
  Valid, issuer not verified  2
  Invalid                     2
  Could not be checked        1
Valid, but with an ingredient that failed the check: 1
A valid signature means that the file does not appear changed since it was
signed, not that its content is true. Who signed is not confirmed.

“No marker found”`);
  expect(italian.stdout).toContain('Firma non valida: il file è cambiato dopo la firma.\n');
  expect(nothing).toMatchObject({ code: 0, stdout: expect.stringContaining('so there was no signature to\ncheck.\n') });
});

test.concurrent('one image named alone has the outcome and the reason in its details', async () => {
  const folder = await folderWith({ 'changed.jpg': told(CAMERA, 'changed'), 'failed.jpg': told(CAMERA, 'fails'), 'resets.jpg': told(CAMERA, 'resets'), 'sound.png': told(AI, 'sound') });

  const [changed, failed, reset, sound] = await Promise.all([
    verify(folder, ['--c2patool', tool, 'changed.jpg']),
    verify(folder, ['--c2patool', tool, 'failed.jpg']),
    verify(folder, ['--c2patool', tool, 'resets.jpg']),
    verify(folder, ['--c2patool', tool, 'sound.png']),
  ]);

  expect(changed.stdout).toContain(`\
Status                      Needs review
                            The signature of the Content Credentials is invalid,
                            and nothing else in the file clearly points to AI.
                            An invalid signature is not a sign of AI: a person
                            should check.
`);
  expect(changed.stdout).toContain(`\
Signature                   Invalid
                            The file changed after it was signed. What its
                            Content Credentials say does not count towards the
                            status.
`);
  // Its status alone, "No marker found", would give 0.
  expect(failed).toMatchObject({ code: 1, stdout: expect.stringContaining('The signature could not be checked') });
  // Our settings were no longer there: nobody knows which ones it read.
  expect(reset).toMatchObject({ code: 1, stdout: expect.stringContaining('The signature could not be checked') });
  expect(sound.stdout).toContain(`\
Signature                   Valid, issuer not verified
                            The file does not appear changed since it was
                            signed. Who signed it is not confirmed, and a valid
                            signature does not mean that the content is true.
`);
  expect(sound.stdout).toMatch(/\n\nSignature checked by c2patool 0\.29\.1, .*\nRules version: 1\.2\n$/);
});

test.concurrent('an image from the web is on the disk only during its check', async () => {
  const images: Record<string, Uint8Array> = { '/first.png': told(AI, 'sound'), '/signed.png': told(AI, 'expired-changed'), '/none.jpg': await readFile(new URL('jpeg/no-metadata.jpg', corpus)) };
  const site = `http://127.0.0.1:${await serve(http.createServer(({ url = '' }, response) => response.writeHead(200, { 'Content-Type': 'image/png' }).end(images[url])))}`;

  const { stdout } = await verify(root, ['--json', '--c2patool', tool, `${site}/first.png`, `${site}/signed.png`, `${site}/none.jpg`]);

  expect(JSON.parse(stdout).files).toMatchObject([{ signature_state: 'untrusted' }, { invalid_reason: 'changed' }, { signature_state: 'unsigned' }]);
  const copy = (await started('expired-changed')).find(({ path }) => !path.endsWith('.png'));
  // With the settings, and without the image before.
  expect(copy).toMatchObject({ modes: ['600', '600', '700'], files: 2 });
  await expect(stat(copy?.path ?? '')).rejects.toThrow('ENOENT');
});

test.concurrent('Ctrl-C, or the end of the command, stops the check and leaves nothing behind', async () => {
  const folder = await folderWith({
    '1/a.jpg': 'jpeg/xmp-generated.jpg',
    '1/b.png': told(AI, 'ctrl-c'),
    '1/c.jpg': 'jpeg/xmp-generated.jpg',
    '2/b.png': told(AI, 'terminated'),
  });

  const [interrupted, terminated] = await Promise.all([
    verify(folder, ['--c2patool', tool, '1']),
    verify(folder, ['--c2patool', tool, '2']),
  ]);

  expect(interrupted.code).toBe(130);
  expect(interrupted.stdout).toMatch(/^Generated with AI +1\/a\.jpg\n\nPartial report: [^]*Total +1\n/);
  expect(terminated.code).toBe(143);
  for (const { pid } of [...(await started('ctrl-c')), ...(await started('terminated'))]) {
    // Killed as the command ended, it can still be there for a moment.
    await vi.waitFor(() => expect(() => process.kill(pid, 0)).toThrow('ESRCH'));
  }
});

test.concurrent('c2patool is looked for only in the full paths of PATH, and without one nothing is scanned', async () => {
  const folder = await folderWith({ 'a.png': told(AI, 'sound'), 'text': 'other/gif.gif' });
  await mkdir(join(folder, 'bin/c2patool'), { recursive: true });
  // In the current folder, one that must never be started.
  await writeFile(join(folder, 'c2patool'), `#!/bin/sh\ntouch '${join(folder, 'started')}'\necho c2patool 6.6.6\n`, { mode: 0o755 });
  await writeFile(join(folder, 'other'), '#!/bin/sh\necho python 3.0\n', { mode: 0o755 });
  // One that accepts any settings, one that no settings suit, and one that is not where `link/..` seems to lead.
  await writeFile(join(folder, 'deaf'), '#!/bin/sh\necho c2patool 0.29.1\n', { mode: 0o755 });
  await writeFile(join(folder, 'broken'), '#!/bin/sh\n[ "$1" = --version ] && echo c2patool 0.29.1\n', { mode: 0o755 });
  // One that crashes instead of refusing the broken settings, and one after which nothing can be written.
  await writeFile(join(folder, 'crashes'), '#!/bin/sh\n[ "$1" = --version ] && exec echo c2patool 0.29.1\n[ "$(cat "$3")" != "{" ] || kill -9 $$\n', { mode: 0o755 });
  await writeFile(join(folder, 'dies'), '#!/bin/sh\n[ "$1" = --version ] && exec echo c2patool 0.29.1\n[ "$(cat "$3")" = "{" ] || kill -9 $$\nexit 1\n', { mode: 0o755 });
  await writeFile(join(folder, 'closes'), '#!/bin/sh\nchmod 500 .\necho c2patool 0.29.1\n', { mode: 0o755 });
  await symlink(join(tools, 'inside'), join(folder, 'link'));
  const path = (...entries: string[]) => ({ locale: { PATH: entries.join(delimiter) } });

  const [found, linked, missing, ...wrong] = await Promise.all([
    verify(folder, ['--json', 'a.png'], path('', '.', 'bin', resolve(folder, 'bin'), tools)),
    verify(folder, ['--json', '--c2patool', 'link/../wrapper', 'a.png']),
    verify(folder, ['a.png'], path('', '.', 'bin', '')),
    ...['bin', 'text', 'other', 'deaf', 'broken', 'crashes', 'dies', 'closes', 'nothing'].map((name) => verify(folder, ['--c2patool', name, 'a.png'])),
  ]);
  const alone = await imprinta(folder, ['scan', '--c2patool', tool, 'a.png']);

  expect(JSON.parse(found.stdout)).toMatchObject({ c2patool_version: '0.29.1' });
  expect(JSON.parse(linked.stdout)).toMatchObject({ c2patool_version: '0.29.1' });
  expect(missing).toMatchObject({ code: 2, stdout: '', stderr: expect.stringMatching(/^c2patool, .* was not found .*\nTo install c2patool: https:/) });
  expect(wrong.map(({ code, stdout, stderr }) => [code, stdout, stderr.split('\n', 1)[0]])).toEqual([
    [2, '', 'Not a program that can be started: bin'],
    [2, '', 'Not a program that can be started: text'],
    [2, '', 'This program does not start, or is not c2patool: other'],
    [2, '', 'This c2patool does not read the settings that keep it off the network, as can happen with an old version, in a container or in a sandbox: deaf'],
    [2, '', 'This c2patool does not read the settings that keep it off the network, as can happen with an old version, in a container or in a sandbox: broken'],
    [2, '', 'This c2patool did not finish the trial that comes before the scan, as can happen when it crashes or takes more than 10 seconds: crashes'],
    [2, '', 'This c2patool did not finish the trial that comes before the scan, as can happen when it crashes or takes more than 10 seconds: dies'],
    [2, '', expect.stringMatching(/^The files that c2patool needs could not be written in the temporary folder, which may be full: /)],
    [2, '', 'Not found: nothing'],
  ]);
  expect(alone).toMatchObject({ code: 2, stdout: '', stderr: expect.stringContaining('add --verify-signatures') });
  expect(await readdir(folder)).not.toContain('started');
});
