import { execFile } from 'node:child_process';
import { chmod, copyFile, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { detect } from '@ai-media-inspector/core';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const corpus = new URL('../../../vendor/ai-media-inspector/tests/corpus/', import.meta.url);

const GENERATED = 'jpeg/xmp-generated.jpg';
const EDITED = 'jpeg/xmp-edited.jpg';
const REVIEW = 'jpeg/iptc-ai-system.jpg';
const NO_MARKER = 'jpeg/no-metadata.jpg';
const DAMAGED = 'jpeg/xmp-external-entity.jpg';
const GIF = 'other/gif.gif';

let root: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'aimi-'));
});

afterAll(() => rm(root, { recursive: true }));

/** A new folder with the given files: the path of a corpus image, or bytes. */
async function folderWith(files: Record<string, string | Uint8Array>): Promise<string> {
  const folder = await mkdtemp(join(root, 'test-'));
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(folder, name)), { recursive: true });
    if (typeof content === 'string') await copyFile(new URL(content, corpus), join(folder, name));
    else await writeFile(join(folder, name), content);
  }
  return folder;
}

interface Run {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

function aimi(
  cwd: string,
  args: string[],
  { locale = { LC_ALL: 'en_US.UTF-8' } as Record<string, string>, atFirstLine = '', preload = '' } = {},
): Promise<Run> {
  return new Promise((resolve) => {
    const options = { cwd, env: { ...process.env, ...locale } };
    const code = atFirstLine === '' ? preload : runAtFirstLine(atFirstLine);
    const nodeArgs = code === '' ? [] : ['--import', `data:text/javascript,${encodeURIComponent(code)}`];
    const child = execFile(process.execPath, [...nodeArgs, cli, ...args], options, (_error, stdout, stderr) =>
      resolve({ code: child.exitCode, stdout, stderr }),
    );
  });
}

/**
 * Code to load before the command, which runs `code` inside the command the moment it prints its first
 * line. From the test, the same act could come after the Scan has ended.
 */
function runAtFirstLine(code: string): string {
  return `
    import fs from 'node:fs';
    const write = process.stdout.write;
    process.stdout.write = function (...args) {
      process.stdout.write = write;
      ${code}
      return write.apply(this, args);
    };
  `;
}

test.concurrent('scans a folder and its subfolders, and --all lists every image', async () => {
  const generated = await readFile(new URL(GENERATED, corpus));
  const folder = await folderWith({
    'photos/a-damaged.jpg': DAMAGED,
    'photos/animation.GIF': GIF,
    'photos/cut-short.jpg': generated.subarray(0, -9),
    'photos/deep/er/edited.jpg': EDITED,
    'photos/deep/plain.jpg': NO_MARKER,
    'photos/empty.jpg': new Uint8Array(),
    'photos/no-extension': GENERATED,
    // Not images: ignored.
    'photos/empty.txt': new Uint8Array(),
    'photos/notes.txt': GIF,
    'photos/ico': GIF,
    // Hidden, or outside the folder: skipped.
    'photos/.hidden.jpg': GENERATED,
    'photos/.hidden/a.jpg': GENERATED,
    'outside/a.jpg': GENERATED,
  });
  await symlink(join(folder, 'outside'), join(folder, 'photos/link'));
  await symlink(join(folder, 'outside/a.jpg'), join(folder, 'photos/link.jpg'));
  // Opening a pipe would never end.
  await promisify(execFile)('mkfifo', [join(folder, 'photos/pipe.jpg')]);

  expect(await aimi(folder, ['scan', '--all', 'photos'])).toEqual({
    code: 1,
    stderr: '',
    stdout: `\
Analysis error      photos/a-damaged.jpg
                    The XMP metadata is corrupt.
Unsupported format  photos/animation.GIF
Generated with AI   photos/cut-short.jpg
                    Partial read: The file structure is corrupt.
Edited with AI      photos/deep/er/edited.jpg
No marker found     photos/deep/plain.jpg
Analysis error      photos/empty.jpg
                    The file is empty.
Generated with AI   photos/no-extension

Images by status
  Generated with AI   2
  Edited with AI      1
  Needs review        0
  No marker found     1
  Unsupported format  1
  Analysis error      2
  Total               7

“No marker found” never means the image is not AI.
Rules version: 1.1
`,
  });
});

test.concurrent('lists only the images that need a look, in Italian on an Italian system', async () => {
  const folder = await folderWith({
    'a.jpg': EDITED,
    'b.jpg': NO_MARKER,
    'c.gif': GIF,
    'd.jpg': DAMAGED,
    'e.jpg': REVIEW,
  });

  expect(await aimi(folder, ['scan', '.'], {
    // Empty variables count as unset.
    locale: { LC_ALL: '', LC_MESSAGES: '', LANG: 'it_IT.UTF-8' },
  })).toEqual({
    code: 1,
    stderr: '',
    stdout: `\
Modificata con IA         a.jpg
Errore di analisi         d.jpg
                          I metadati XMP sono danneggiati.
Da verificare             e.jpg

Immagini per stato
  Generata con IA           0
  Modificata con IA         1
  Da verificare             1
  Nessun marcatore trovato  1
  Formato non supportato    1
  Errore di analisi         1
  Totale                    5

“Nessun marcatore trovato” non significa mai che l’immagine non sia IA.
Versione delle regole: 1.1
`,
  });
  // On its own, since the others above also give 1.
  expect(await aimi(folder, ['scan', 'e.jpg'])).toMatchObject({ code: 1 });
});

test.concurrent('exits 0 when no image needs a look', async () => {
  const folder = await folderWith({ 'a.jpg': NO_MARKER, 'b.gif': GIF });

  expect(await aimi(folder, ['scan', '.'])).toMatchObject({ code: 0, stdout: expect.stringMatching(/Total +2\n/) });
});

test.concurrent('says so when there is no image, and exits 0', async () => {
  const folder = await folderWith({ 'notes.txt': GIF });

  const { code, stdout } = await aimi(folder, ['scan', 'notes.txt']);

  expect(code).toBe(0);
  expect(stdout).toMatch(/Total +0\n\nNo images were found in what was read\.\n/);
});

test.concurrent('what becomes a symlink during the Scan is not followed', async () => {
  const folder = await folderWith({
    'photos/a.jpg': GENERATED,
    'photos/b.jpg': NO_MARKER,
    'photos/c/a.jpg': NO_MARKER,
    'outside/a.jpg': GENERATED,
  });

  const { stdout } = await aimi(folder, ['scan', 'photos'], {
    atFirstLine: `
      fs.rmSync('photos/b.jpg');
      fs.symlinkSync('../outside/a.jpg', 'photos/b.jpg');
      fs.rmSync('photos/c', { recursive: true });
      fs.symlinkSync('../outside', 'photos/c');
    `,
  });

  expect(stdout).toMatch(/^Generated with AI   photos\/a\.jpg\n\n/);
  expect(stdout).toMatch(/Total +1\n/);
});

test.concurrent('a path named directly is read even when hidden or a symlink, and only once', async () => {
  const folder = await folderWith({ 'photos/a.jpg': GENERATED, 'photos/.hidden.jpg': GENERATED });
  await symlink('photos/a.jpg', join(folder, 'link.jpg'));

  const { code, stdout } = await aimi(folder, ['scan', 'link.jpg', 'photos/.hidden.jpg', 'photos', 'photos/a.jpg']);

  expect(code).toBe(1);
  expect(stdout.split('\n\n')[0]).toBe('Generated with AI   link.jpg\nGenerated with AI   photos/.hidden.jpg');
  expect(stdout).toMatch(/Total +2\n/);
});

test.concurrent('a usage error exits 2 before anything is read', async () => {
  const folder = await folderWith({ 'a.jpg': GENERATED });

  const [missing, pipe, option, noPath, both] = await Promise.all([
    aimi(folder, ['scan', 'a.jpg', 'missing\u001b[2J.jpg']),
    aimi(folder, ['scan', '/dev/null'], { locale: { LC_ALL: 'it_IT.UTF-8' } }),
    aimi(folder, ['scan', '--al\u001bl', 'a.jpg']),
    aimi(folder, ['scan']),
    aimi(folder, ['scan', '--json', '--csv', 'a.jpg']),
  ]);

  const usage = 'Usage: aimi scan [--all] [--json | --csv] <file or folder>...\n';
  expect(missing).toEqual({ code: 2, stdout: '', stderr: `Not found: missing\uFFFD[2J.jpg\n${usage}` });
  expect(pipe).toEqual({
    code: 2,
    stdout: '',
    stderr: 'Non è un file né una cartella: /dev/null\nUso: aimi scan [--all] [--json | --csv] <file o cartella>...\n',
  });
  expect(option).toEqual({ code: 2, stdout: '', stderr: `Unknown option: --al\uFFFDl\n${usage}` });
  expect(noPath).toEqual({ code: 2, stdout: '', stderr: usage });
  expect(both).toEqual({ code: 2, stdout: '', stderr: `Use either --json or --csv, not both.\n${usage}` });
});

test.concurrent('--help explains the options and exits 0', async () => {
  const { code, stdout, stderr } = await aimi(root, ['scan', '--help']);

  expect({ code, stderr }).toEqual({ code: 0, stderr: '' });
  expect(stdout).toMatch(/^Usage: aimi scan .*--json .*--csv /s);
});

// Characters that JSON.stringify leaves as they are, and that a terminal would obey.
const HOSTILE_NAME = 'b\u009b2J\u202e\u2028.jpg';

test.concurrent('--json gives the core\'s result for every file, the same in every language', async () => {
  const images = {
    'photos/a.jpg': NO_MARKER,
    [`photos/${HOSTILE_NAME}`]: 'jpeg/remote-reference.jpg',
    'photos/c.jpg': DAMAGED,
    'photos/d.webp': 'webp/mention-unreadable-exif.webp',
  };
  const folder = await folderWith({ ...images, 'photos/notes.txt': GIF });

  const [english, italian, nothing] = await Promise.all([
    aimi(folder, ['scan', '--json', join(folder, 'photos')]),
    aimi(folder, ['scan', '--json', join(folder, 'photos')], { locale: { LC_ALL: 'it_IT.UTF-8' } }),
    aimi(folder, ['scan', '--json', 'photos/notes.txt']),
  ]);

  const files = await Promise.all(
    Object.entries(images).map(async ([path, image]) => {
      const { error_reason, detector_version, rules_version, ...result } = await detect(await readFile(new URL(image, corpus)));
      return { path: join(folder, path), ...result }; // As named.
    }),
  );
  const report = { detector_version: expect.stringMatching(/^\d+\.\d+\.\d+/), rules_version: '1.1', unreadable_folders: [], partial: false };
  expect(JSON.parse(english.stdout)).toStrictEqual({ ...report, files });
  expect(english).toMatchObject({ code: 1, stderr: '' });
  expect(english.stdout).not.toMatch(/[^\P{Cc}\n]|[\p{Zl}\p{Zp}\p{Bidi_Control}]/u);
  expect(italian).toEqual(english);
  expect(nothing.code).toBe(0);
  expect(JSON.parse(nothing.stdout)).toStrictEqual({ ...report, files: [] });
});

// Together the names start with everything that can lead to a formula, but the NUL no name can hold.
const CSV_IMAGES = {
  '\tplain.jpg': NO_MARKER,
  '\nunreadable.webp': 'webp/c2pa-brotli-alone.webp',
  '\ranimation.gif': GIF,
  ' =1+"1",\u001b.jpg': 'jpeg/iptc-ai-system-tool.jpg',
  '\u00a0\u0085\u180e\u200b\ufeff\uff1ddamaged.jpg': DAMAGED,
  '+skipped.png': 'png/mention-unreadable-text.png',
  '-cut.heic': 'heic/damage-c2pa-truncated-then-xmp.heic',
  '@remote.jpg': 'jpeg/remote-reference.jpg',
  '\uff0bingredient.png': 'png/c2pa-ingredient-parent-of.png',
};

test.concurrent('--csv has the words of the plugin, a line for every file, and no text of the files', async () => {
  const folder = await folderWith({ ...CSV_IMAGES, 'notes.txt': GIF });

  // Named by its full path, and still shown by the one from the current folder.
  const [english, italian] = await Promise.all([
    aimi(folder, ['scan', '--csv', await realpath(folder)]),
    // From the folder above, so that no path starts with a sign.
    aimi(root, ['scan', '--csv', basename(folder)], { locale: { LC_ALL: 'it_IT.UTF-8' } }),
  ]);

  const c2pa = 'Present (provenance information, not a sign of AI by itself)';
  const parent = 'Digital Source Type · C2PA manifest · Ingredient: the file is an edit of it';
  const remote = 'Reference to a remote manifest, not retrieved or verified';
  expect(english).toMatchObject({ code: 1, stderr: '' });
  expect(english.stdout.split('\r\n')).toEqual([
    '\uFEFF"File","Status","Status code","Error","IPTC","C2PA","Signature","AI tool","Deciding signal","Confidence","Rules version"',
    `"'\tplain.jpg","No marker found","no_marker","","None found","None found","No signature","None found","","","1.1"`,
    `"'\nunreadable.webp","No marker found","no_marker","","None found","Present, not readable","Not verified","Not known","","","1.1"`,
    `"'\ranimation.gif","Unsupported format","unsupported","","Not known","Not known","Not known","Not known","","","1.1"`,
    `"' =1+""1"",\u001b.jpg","Needs review","review","","None found","None found","No signature","ChatGPT, DALL-E, Google Gemini","IPTC AI field · XMP · This file","Low","1.1"`,
    `"'+skipped.png","No marker found","no_marker","","None found","None found","No signature","Not known","","","1.1"`,
    `"'-cut.heic","Generated with AI","generated","Partial read: The C2PA manifest store is corrupt.","Present","Present, not readable","Not verified","Not known","Digital Source Type · XMP · This file","High","1.1"`,
    `"'@remote.jpg","No marker found","no_marker","","None found","${remote}","Not verified","None found","","","1.1"`,
    `"'\u00a0\u0085\u180e\u200b\ufeff\uff1ddamaged.jpg","Analysis error","error","The XMP metadata is corrupt.","Not known","Not known","Not known","Not known","","","1.1"`,
    `"'\uff0bingredient.png","Generated with AI","generated","","None found","${c2pa}","Not verified","None found","${parent}","Medium","1.1"`,
    '',
  ]);

  const lines = italian.stdout.split('\r\n');
  expect(lines).toHaveLength(11);
  expect(lines[0]).toBe(
    '\uFEFF"File","Stato","Codice stato","Errore","IPTC","C2PA","Firma","Strumento IA","Segnale decisivo","Affidabilità","Versione delle regole"',
  );
  expect(lines[6]).toBe(
    `"${basename(folder)}/-cut.heic","Generata con IA","generated","Lettura parziale: L’archivio di manifest C2PA è danneggiato.","Presente","Presente, non leggibile","Non verificata","Non noto","Digital Source Type · XMP · Questo file","Alta","1.1"`,
  );
});

test.concurrent('--csv on a terminal does not let a file name drive it', async () => {
  const folder = await folderWith({ '\uff20\u001b[2J\n.jpg': NO_MARKER });

  const { stdout } = await aimi(folder, ['scan', '--csv', '.'], { preload: 'process.stdout.isTTY = true;' });

  expect(stdout).toContain('\r\n"\'\uff20\uFFFD[2J\uFFFD.jpg",');
});

test.concurrent('a file name cannot drive the terminal or fake a line', async () => {
  const folder = await folderWith({ 'a\u001b[2J\nNo marker found  b\u202e.jpg': GENERATED });

  const { stdout } = await aimi(folder, ['scan', '.']);

  expect(stdout.split('\n')[0]).toBe('Generated with AI   a\uFFFD[2J\uFFFDNo marker found  b\uFFFD.jpg');
});

// Root can read everything.
test.skipIf(process.getuid?.() === 0).concurrent('what cannot be read is reported and exits 1', async () => {
  const folder = await folderWith({ '\uff0dfile/a.jpg': NO_MARKER, 'folder/locked\u001b/a.jpg': NO_MARKER });
  await chmod(join(folder, '\uff0dfile/a.jpg'), 0);
  await chmod(join(folder, 'folder/locked\u001b'), 0);

  try {
    const [file, subfolder, json, csv] = await Promise.all([
      aimi(folder, ['scan', '\uff0dfile']),
      aimi(folder, ['scan', 'folder']),
      aimi(folder, ['scan', '--json', '.']),
      aimi(folder, ['scan', '--csv', '.']),
    ]);

    expect(file.code).toBe(1);
    expect(file.stdout).toContain('Analysis error      \uff0dfile/a.jpg\n                    The file could not be read.\n');
    expect(subfolder.code).toBe(1);
    expect(subfolder.stdout).toContain('Folder not read     folder/locked\uFFFD\n');
    expect(subfolder.stdout).toContain('Folders that could not be read, whose images are not counted: 1\n');
    expect(subfolder.stdout).toContain('No images were found in what was read.\n');
    // A program reads stdout, a person stderr.
    const stderr = 'Folder not read: folder/locked\uFFFD\n';
    expect(json).toMatchObject({ code: 1, stderr });
    expect(JSON.parse(json.stdout)).toMatchObject({
      files: [{ path: '\uff0dfile/a.jpg', status: 'error', signals: [], error: 'failed' }],
      unreadable_folders: ['folder/locked\u001b'],
    });
    expect(csv).toMatchObject({ code: 1, stderr });
    expect(csv.stdout).toContain('\r\n"\'\uff0dfile/a.jpg","Analysis error","error","The file could not be read.",');
  } finally {
    await chmod(join(folder, 'folder/locked\u001b'), 0o700);
  }
});

test.concurrent('Ctrl-C ends with the partial Report', async () => {
  const names = Array.from({ length: 50 }, (_, index) => `${index + 10}.jpg`);
  const folder = await folderWith(Object.fromEntries(names.map((name) => [name, GENERATED])));

  const atFirstLine = "process.kill(process.pid, 'SIGINT');";
  const [{ code, stdout }, json, csv] = await Promise.all([
    aimi(folder, ['scan', '.'], { atFirstLine }),
    aimi(folder, ['scan', '--json', '.'], { atFirstLine }),
    aimi(folder, ['scan', '--csv', '.'], { atFirstLine }),
  ]);

  expect(code).toBe(130);
  expect(stdout).toContain(
    '\n\nPartial report: the scan was interrupted, and what it had not reached yet is not counted.\n\nImages by status\n',
  );
  const listed = stdout.match(/^Generated with AI/gm)?.length ?? 0;
  expect(listed).toBeGreaterThan(0);
  expect(listed).toBeLessThan(names.length);
  expect(stdout).toMatch(new RegExp(`Total +${listed}\\n`));

  const stderr = 'Partial report: the scan was interrupted, and what it had not reached yet is not counted.\n';
  expect(json).toMatchObject({ code: 130, stderr });
  const { files, partial } = JSON.parse(json.stdout);
  expect(partial).toBe(true);
  expect(files.length).toBeLessThan(names.length);
  expect(csv).toMatchObject({ code: 130, stderr });
});
