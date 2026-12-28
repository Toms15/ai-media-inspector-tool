import { chmod, lstat, readdir, readFile, stat, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { detect } from '@imprinta/core';
import { corpus, folderWith, imprinta, onTerminal } from './command.ts';

const PLAIN = 'jpeg/no-metadata.jpg';
const GENERATED = 'jpeg/xmp-generated.jpg';
const MARK = ['mark', '--origin', 'generated'];

const original = (name: string): Promise<Buffer> => readFile(new URL(name, corpus));

/** Code to load before the command, which can then replace what it finds in `fs` and `promises`. */
const patched = (code: string): { preload: string } => ({
  preload: `import fs, { promises } from 'node:fs'; import { syncBuiltinESMExports } from 'node:module'; ${code}; syncBuiltinESMExports();`,
});

test.concurrent('marks a copy of each file, goes on after a refusal, and says what came of each', async () => {
  const folder = await folderWith({
    'a.jpg': PLAIN,
    'b   c.png': 'png/no-metadata.png',
    'c.jpg': 'jpeg/remote-reference.jpg',
    'done.jpg': GENERATED,
    'photos/d.jpg': PLAIN,
    'photos/d-ai.jpg': Buffer.from('theirs'),
    'e\x1b[2J.gif': new Uint8Array(9),
  });
  const files = ['a.jpg', './a.jpg', 'c.jpg', 'photos/d.jpg', 'e\x1b[2J.gif', 'b   c.png'];
  await chmod(join(folder, 'a.jpg'), 0o640);

  expect(await imprinta(folder, [...MARK, '--ai-system', 'DALL-E', ...files])).toEqual({
    code: 1,
    stderr: '',
    stdout: `\
Marked          a.jpg
                Marked copy: a-ai.jpg
Not marked      c.jpg
                This image has C2PA provenance (an embedded manifest or a
                  remote manifest reference). Writing would invalidate its
                  signature, so it is never written.
Not marked      photos/d.jpg
                There is already a file with the name of the copy, and it is
                  never overwritten: photos/d-ai.jpg
Not marked      e\uFFFD[2J.gif
                Writing is possible only on JPEG, PNG and WebP images.
Marked          b[…]c.png
                Marked copy: b[…]c-ai.png
`,
  });

  expect(await readdir(folder)).toEqual(
    ['a-ai.jpg', 'a.jpg', 'b   c-ai.png', 'b   c.png', 'c.jpg', 'done.jpg', 'e\x1b[2J.gif', 'photos'],
  );
  expect(await readdir(join(folder, 'photos'))).toEqual(['d-ai.jpg', 'd.jpg']);
  expect(await readFile(join(folder, 'photos/d-ai.jpg'), 'utf8')).toBe('theirs');
  expect(await readFile(join(folder, 'a.jpg'))).toEqual(await original(PLAIN));
  expect((await stat(join(folder, 'a-ai.jpg'))).mode & 0o777).toBe(0o640);
  expect(await detect(await readFile(join(folder, 'a-ai.jpg')))).toMatchObject({ status: 'generated', ai_tools: ['DALL-E'] });

  // Nothing to write is a success, and makes no copy.
  expect(await imprinta(folder, [...MARK, 'done.jpg', 'a-ai.jpg'], { locale: { LC_ALL: 'it_IT.UTF-8' }, preload: onTerminal() })).toEqual({
    code: 0,
    stderr: '',
    stdout: `\
\x1b[1mGià marcata\x1b[22m  done.jpg
             Il file contiene già ciò che dichiari: non è stato scritto nulla.
\x1b[1mGià marcata\x1b[22m  a-ai.jpg
             Il file contiene già ciò che dichiari: non è stato scritto nulla.
`,
  });
  expect(await readdir(folder)).toHaveLength(8);
});

test.concurrent('--in-place changes the file itself, with its permissions, and a symlink stays one', async () => {
  const folder = await folderWith({ 'store/a.jpg': PLAIN, 'locked.jpg': PLAIN });
  const file = join(folder, 'store/a.jpg');
  await chmod(file, 0o604);
  await chmod(join(folder, 'locked.jpg'), 0o444);
  await symlink('store/a.jpg', join(folder, 'link.jpg'));

  expect(await imprinta(folder, ['mark', '--in-place', '--origin=edited', 'link.jpg', 'locked.jpg'])).toEqual({
    code: 1,
    stderr: '',
    stdout: `\
Marked          link.jpg
                The file itself was changed.
Not marked      locked.jpg
                The result could not be saved. Check the permissions of the
                  file and its folder, and the free space.
`,
  });
  expect((await lstat(join(folder, 'link.jpg'))).isSymbolicLink()).toBe(true);
  expect((await stat(file)).mode & 0o777).toBe(0o604);
  expect(await detect(await readFile(file))).toMatchObject({ status: 'edited' });
  expect(await readFile(join(folder, 'locked.jpg'))).toEqual(await original(PLAIN));
  expect([await readdir(folder), await readdir(join(folder, 'store'))]).toEqual([['link.jpg', 'locked.jpg', 'store'], ['a.jpg']]);
});

// Root can enter every folder.
test.skipIf(process.getuid?.() === 0).concurrent('a path that cannot be looked up hides no other file', async () => {
  const folder = await folderWith({ 'a.jpg': PLAIN, 'lock/in/b.jpg': PLAIN });
  await symlink('lock/in', join(folder, 'link'));
  await chmod(join(folder, 'lock'), 0);

  try {
    // Neither `..` can be reached, whatever the paths look like. The last two are the same file.
    const paths = ['link/../a.jpg', 'link/../a.jpg', 'lock/../a.jpg', 'a.jpg', './a.jpg'];
    const scanned = await imprinta(folder, ['scan', '--json', ...paths]);
    expect(JSON.parse(scanned.stdout).files).toMatchObject([
      { path: 'link/../a.jpg', status: 'error' },
      { path: 'lock/../a.jpg', status: 'error' },
      { path: 'a.jpg', status: 'no_marker' },
    ]);
    expect(await imprinta(folder, [...MARK, ...paths])).toEqual({
      code: 1,
      stderr: '',
      stdout: `\
Not marked      link/../a.jpg
                The file could not be read, or it changed in the meantime.
Not marked      lock/../a.jpg
                The file could not be read, or it changed in the meantime.
Marked          a.jpg
                Marked copy: a-ai.jpg
`,
    });
  } finally {
    await chmod(join(folder, 'lock'), 0o700);
  }
});

test.concurrent('a usage error exits 2 and writes nothing', async () => {
  const folder = await folderWith({ 'a.jpg': PLAIN, 'photos/b.jpg': PLAIN });
  const cases: [args: string[], message: string][] = [
    [[...MARK, 'a.jpg', 'photos'], 'This is a folder: photos. Name the images one by one: each marking is a declaration about that image.'],
    [[...MARK, 'a.jpg', 'missing.jpg'], 'Not found: missing.jpg'],
    [['mark', 'a.jpg'], 'Say what to declare: --origin generated or --origin edited.'],
    [['mark', '--origin', 'ai', 'a.jpg'], 'Say what to declare: --origin generated or --origin edited.'],
    [['mark', 'a.jpg', '--origin'], '--origin needs a value.'],
    [[...MARK, '--ai-system', '--in-place', 'a.jpg'], '--ai-system needs a value.'],
    [[...MARK, '--ai-system=', 'a.jpg'], 'The name of the AI system must be plain text, not empty and at most 200 bytes long.'],
    [[...MARK, '--json', 'a.jpg'], 'Unknown option: --json'],
    [['scan', '--in-place', 'a.jpg'], 'Unknown option: --in-place'],
  ];
  await Promise.all(
    cases.map(async ([args, message]) => {
      const { code, stdout, stderr } = await imprinta(folder, args);
      expect({ code, stdout, message: stderr.split('\nUsage: ')[0] }).toEqual({ code: 2, stdout: '', message });
    }),
  );
  expect(await readdir(folder)).toEqual(['a.jpg', 'photos']);
});

test.concurrent('whatever happens while it runs, no file is overwritten or left halfway', async () => {
  const appears = `const { linkSync } = fs; fs.linkSync = (from, to) => { fs.writeFileSync(to, 'theirs'); linkSync(from, to); }`;
  const noLinks = `fs.linkSync = () => { throw Object.assign(new Error(), { code: 'ENOTSUP' }); }`;
  const whileWriting = (act: string): string =>
    `const { open } = promises; promises.open = async (...args) => { const file = await open(...args); ${act}; return file; }`;

  const run = async (code: string, files: Record<string, string | Uint8Array> = {}, options: string[] = []) => {
    const folder = await folderWith({ 'a.jpg': PLAIN, ...files });
    const { code: exitCode, stdout, stderr } = await imprinta(folder, [...MARK, ...options, 'a.jpg'], patched(code));
    const isSame = (await readFile(join(folder, 'a.jpg'))).equals(await original(PLAIN));
    const copy = await readFile(join(folder, 'a-ai.jpg'), 'latin1').catch(() => null);
    return { exitCode, said: stdout + stderr, isSame, copy, names: (await readdir(folder)).join(' ') };
  };
  const theirs = { 'a-ai.jpg': Buffer.from('theirs') };

  const [appeared, linkless, linklessTaken, stopped, changed, full, fullInPlace] = await Promise.all([
    run(appears),
    run(noLinks),
    run(noLinks, theirs),
    run(whileWriting(`process.emit('SIGINT')`)),
    run(whileWriting(`fs.appendFileSync('a.jpg', 'x')`)),
    run(whileWriting(`file.sync = () => Promise.reject(new Error('ENOSPC'))`)),
    run(whileWriting(`file.sync = () => Promise.reject(new Error('ENOSPC'))`), {}, ['--in-place']),
  ]);

  expect(appeared).toMatchObject({ exitCode: 1, isSame: true, copy: 'theirs', names: 'a-ai.jpg a.jpg' });
  expect(linkless).toMatchObject({ exitCode: 0, isSame: true, names: 'a-ai.jpg a.jpg' });
  expect(linkless.copy).toContain('trainedAlgorithmicMedia');
  expect(linklessTaken).toMatchObject({ exitCode: 1, isSame: true, copy: 'theirs', names: 'a-ai.jpg a.jpg' });
  expect(stopped).toMatchObject({ exitCode: 130, isSame: true, names: 'a.jpg' });
  expect(stopped.said).toBe('Interrupted. The files not listed above were not marked.\n');
  expect(changed).toMatchObject({ exitCode: 1, names: 'a.jpg' });
  expect(changed.said).toContain('it changed in the meantime');
  for (const outcome of [full, fullInPlace]) expect(outcome).toMatchObject({ exitCode: 1, isSame: true, names: 'a.jpg' });
});
