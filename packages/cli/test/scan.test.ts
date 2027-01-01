import { execFile } from 'node:child_process';
import { chmod, readFile, realpath, symlink } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { crc32 } from 'node:zlib';
import { expect, test } from 'vitest';
import { detect } from '@imprinta/core';
import { corpus, folderWith, imprinta, onTerminal, root } from './command.ts';

const GENERATED = 'jpeg/xmp-generated.jpg';
const EDITED = 'jpeg/xmp-edited.jpg';
const REVIEW = 'jpeg/iptc-ai-system.jpg';
const NO_MARKER = 'jpeg/no-metadata.jpg';
const DAMAGED = 'jpeg/xmp-external-entity.jpg';
const GIF = 'other/gif.gif';

/** The namespaces of the XMP the tests write. */
const XMLNS = [
  'xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"',
  'xmlns:xmp="http://ns.adobe.com/xap/1.0/"',
  'xmlns:iptc="http://iptc.org/std/Iptc4xmpExt/2008-02-29/"',
].join(' ');

/** A JPEG that has nothing but XMP with these properties, written as attributes. */
function jpegWithXmp(attributes: string): Uint8Array {
  const xmp = `http://ns.adobe.com/xap/1.0/\0<rdf:RDF ${XMLNS}><rdf:Description ${attributes}/></rdf:RDF>`;
  const payload = Buffer.from(xmp);
  const length = payload.length + 2;
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, length >> 8, length & 0xff]), payload, Buffer.from([0xff, 0xd9])]);
}

/** A corpus JPEG with this XMP before all it has. */
async function withXmp(name: string, attributes: string): Promise<Uint8Array> {
  const jpeg = await readFile(new URL(name, corpus));
  return Buffer.concat([jpegWithXmp(attributes).subarray(0, -2), jpeg.subarray(2)]);
}

/** A corpus PNG with texts of its C2PA chunk replaced by others of the same length. */
async function withC2paTexts(name: string, texts: Record<string, string>): Promise<Uint8Array> {
  let png = (await readFile(new URL(name, corpus))).toString('latin1');
  for (const [from, to] of Object.entries(texts)) png = png.replace(from, to.padEnd(from.length));
  const bytes = Buffer.from(png, 'latin1');
  const type = bytes.indexOf('caBX');
  const end = type + 4 + bytes.readUInt32BE(type - 4);
  bytes.writeUInt32BE(crc32(bytes.subarray(type, end)), end);
  return bytes;
}

/** A corpus PNG with a chunk of this XMP property after its header, skipped for its wrong CRC. */
async function withSkippedProperty(name: string, property: string): Promise<Uint8Array> {
  const png = await readFile(new URL(name, corpus));
  const data = Buffer.from(`tEXt${property}\0a value`);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length - 4);
  const end = 33; // Of the signature and IHDR.
  return Buffer.concat([png.subarray(0, end), length, data, Buffer.alloc(4), png.subarray(end)]);
}

const SOURCE_TYPE = 'Iptc4xmpExt:DigitalSourceType';

const NAMES_TOOLS = jpegWithXmp(
  'iptc:AISystemUsed="Midjourney, Kling, InvokeAI, Grok, Gemini, FLUX, ComfyUI, ChatGPT, Firefly, Stable Diffusion, DALL-E"',
);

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

  expect(await imprinta(folder, ['scan', '--all', 'photos'])).toEqual({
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

Images by provenance metadata
  IPTC and C2PA          0
  IPTC only              3
  C2PA only              0
  Neither IPTC nor C2PA  1
These counts say that the metadata is there, not that it declares AI: cameras
and editing software write it too. “Neither IPTC nor C2PA” does not mean an
image is not AI. Images not supported, not fully read, or whose IPTC Digital
Source Type, or the XMP that may hold it, could not be read are not counted
there.

AI tools mentioned in the metadata
No AI tool name was found in what was read. This does not mean that no AI was
used.

“No marker found” never means the image is not AI.
Rules version: 1.2
`,
  });
});

test.concurrent('lists only the images that need a look, in Italian on an Italian system', async () => {
  const folder = await folderWith({
    // At 80 columns, a terminal would start a line with the forged row.
    [`a.jpg${' '.repeat(49)}Generata con IA           other.jpg`]: EDITED,
    'b.jpg': NO_MARKER,
    'c.gif': GIF,
    'd.jpg': DAMAGED,
    'e.jpg': REVIEW,
    'e2.jpg': jpegWithXmp('xmp:CreatorTool="Kling"'),
    'f.jpg': 'jpeg/remote-reference.jpg',
    'g.jpg': NAMES_TOOLS,
    'h.jpg': 'jpeg/mention-exif.jpg',
    'i.heic': 'heic/damage-c2pa-truncated-then-xmp.heic',
    'j.png': 'png/property-source-type.png',
    // In no combination on account of what was skipped.
    'k.png': await withSkippedProperty('png/no-metadata.png', SOURCE_TYPE),
    'l.png': await withSkippedProperty('png/c2pa-reference-loop.png', SOURCE_TYPE),
    'm.png': 'png/xmp-bad-crc.png',
  });

  expect(await imprinta(folder, ['scan', '.'], {
    // Empty variables count as unset.
    locale: { LC_ALL: '', LC_MESSAGES: '', LANG: 'it_IT.UTF-8' },
  })).toEqual({
    code: 1,
    stderr: '',
    stdout: `\
Modificata con IA         a.jpg[…]Generata con IA[…]other.jpg
Errore di analisi         d.jpg
                          I metadati XMP sono danneggiati.
Da verificare             e.jpg
Da verificare             e2.jpg
Nessun marcatore trovato  f.jpg
                          Content Credentials solo online, non lette.
Da verificare             g.jpg
Da verificare             h.jpg
Generata con IA           i.heic
                          Lettura parziale: L’archivio di manifest C2PA è danneggiato.
Generata con IA           j.png

Immagini per stato
  Generata con IA            2
  Modificata con IA          1
  Da verificare              4
  Nessun marcatore trovato   5
  Formato non supportato     1
  Errore di analisi          1
  Totale                    14

Immagini per metadati di provenienza
  IPTC e C2PA      1
  Solo IPTC        2
  Solo C2PA        2
  Né IPTC né C2PA  5
Questi conteggi dicono che i metadati ci sono, non che dichiarano IA: li
scrivono anche fotocamere e programmi di fotoritocco. “Né IPTC né C2PA” non
significa che un’immagine non sia IA. In quella voce non sono contate le
immagini non supportate, non lette per intero o di cui non si è potuto leggere
l’IPTC Digital Source Type o i dati XMP che potrebbero contenerlo.
C2PA solo online: 1. Il file rimanda soltanto a Content Credentials conservate
online, che non sono state lette e potrebbero dire altro: controllale con uno
strumento che legge le Content Credentials online. Queste immagini sono già
contate sopra.

Strumenti IA menzionati nei metadati
  DALL-E            2
  Kling             2
  Stable Diffusion  2
  Adobe Firefly     1
  ChatGPT           1
  ComfyUI           1
  FLUX              1
  Google Gemini     1
  Grok              1
  InvokeAI          1
Fino a dieci tra gli strumenti IA conosciuti: prima quelli menzionati in più
immagini, poi in ordine di nome. Un nome non prova che lo strumento sia stato
usato. Un’immagine conta una volta per ogni strumento che menziona.

“Nessun marcatore trovato” non significa mai che l’immagine non sia IA.
Versione delle regole: 1.2
`,
  });
  // On its own, since others above also give 1.
  expect(await imprinta(folder, ['scan', 'e.jpg'])).toMatchObject({ code: 1 });
});

test.concurrent('one file named alone says why it has its status', async () => {
  const folder = await folderWith({
    'agent.png': 'png/c2pa-software-agent-openai.png',
    'conflict.png': 'png/parameters-compressed-33-partial.png',
    'mention.webp': 'webp/mention-unreadable-exif.webp',
    'online.jpg': 'jpeg/remote-reference.jpg',
    'unreadable.webp': 'webp/c2pa-brotli-alone.webp',
    'watermark.png': 'png/c2pa-watermark-ambiguous.png',
    'disclosure.png': 'png/c2pa-ai-disclosure.png',
    'traces.png': 'png/novelai.png',
    'composite.jpg': jpegWithXmp('iptc:DigitalSourceType="composite"'),
    'partly.png': 'png/c2pa-compressed-ingredient.png',
    'xmp-only.jpg': await withXmp('jpeg/c2pa-camera-capture.jpg', 'iptc:DigitalSourceType="trainedAlgorithmicMedia"'),
    // Cut short, so it is not read in full.
    'label.jpg': (await readFile(new URL('jpeg/aigc-xmp-other-value.jpg', corpus))).subarray(0, -9),
    'both.png': await withC2paTexts('png/c2pa-ai-disclosure.png', {
      digitalCapture: 'composite',
      modelType: 'other',
      humanOversightLevel: 'another',
    }),
    'photos/only.jpg': EDITED,
    'skipped.png': 'png/xmp-bad-crc.png',
  });

  const it = { locale: { LC_ALL: 'it_IT.UTF-8' } };
  const [agent, agentInItalian, conflict, mention, online, unreadable, watermark, disclosure, traces, composite, partly, xmpOnly, label, both, onlyOne, skipped] = await Promise.all([
    imprinta(folder, ['scan', 'agent.png']),
    imprinta(folder, ['scan', 'agent.png'], it),
    imprinta(folder, ['scan', '--all', 'conflict.png'], it),
    imprinta(folder, ['scan', 'mention.webp']),
    imprinta(folder, ['scan', 'online.jpg'], it),
    imprinta(folder, ['scan', 'unreadable.webp']),
    imprinta(folder, ['scan', 'watermark.png']),
    imprinta(folder, ['scan', 'disclosure.png']),
    imprinta(folder, ['scan', 'traces.png']),
    imprinta(folder, ['scan', 'composite.jpg']),
    imprinta(folder, ['scan', 'partly.png']),
    imprinta(folder, ['scan', 'xmp-only.jpg']),
    imprinta(folder, ['scan', 'label.jpg']),
    imprinta(folder, ['scan', 'both.png']),
    imprinta(folder, ['scan', 'photos']),
    imprinta(folder, ['scan', 'skipped.png']),
  ]);

  expect(agent).toEqual({
    code: 1,
    stderr: '',
    stdout: `\
File                        agent.png
Status                      Generated with AI
Confidence                  High
IPTC (Digital Source Type)  None found
C2PA (Content Credentials)  Declares AI
Signature                   Not verified
                            The signature was not checked: what the Content
                            Credentials say could have been altered. To check
                            it, add --verify-signatures.
Software named              OpenAI Media Service API
AI tools mentioned          OpenAI
                            A name does not prove that the tool was used.

Deciding signal (it gives the status)
  Digital Source Type
    The standard field that says how an image was made.
    Value  http://cv.iptc.org/newscodes/digitalsourcetype/
             trainedAlgorithmicMedia
    Means  Created using generative AI
    Where  C2PA manifest · This file

Confirmations (other AI markers, not in conflict with the status)
  Known generator name
    The name of an AI tool, in a field that says which software was used.
    Value  OpenAI Media Service API
    Where  C2PA manifest · This file
  Known generator name
    Value  gpt-image 2.0
    Where  C2PA manifest · This file

Rules version: 1.2
`,
  });
  expect(agentInItalian.stdout).toContain(`
Firma                       Non verificata
                            La firma non è stata controllata: ciò che dicono le
                            Content Credentials potrebbe essere stato alterato.
                            Per controllarla, aggiungi --verify-signatures.
`);
  expect(conflict.stdout).toBe(`\
File                        conflict.png
Stato                       Modificata con IA
                            Lettura parziale: I metadati superano il limite
                            dell’analisi.
Affidabilità                Alta
IPTC (Digital Source Type)  Dichiara IA
C2PA (Content Credentials)  Non noto: il file non è stato letto per intero
Firma                       Non noto

Segnale decisivo (determina lo stato)
  Digital Source Type
    Il campo standard che dice come è stata creata un’immagine.
    Valore     http://cv.iptc.org/newscodes/digitalsourcetype/
                 compositeWithTrainedAlgorithmicMedia
    Significa  Modificata con un’IA generativa
    Dove       XMP · Questo file

Altre informazioni (non contano per lo stato)
  Parametri di generazione
    Le impostazioni che un generatore di immagini IA salva nel file. Possono
    contenere il prompt, quindi viene mostrato solo il nome del loro campo.
    Valore     parameters
    Dove       Chunk di testo PNG · Questo file
    Nota       In conflitto con lo stato: Modificata con IA
  Parametri di generazione
    Valore     prompt
    Dove       Chunk di testo PNG · Questo file
    Nota       In conflitto con lo stato: Modificata con IA

Versione delle regole: 1.2
`);
  expect(mention.stdout).toContain(`
Metadata not read           ImageDescription (EXIF)
                            It could not be read and was skipped. An AI marker
                            in it would not be listed here.
`);
  expect(mention.stdout).toContain('    Value  UserComment: ChatGPT\n');
  // It was not read, may say more, and its address is on one line, to be copied.
  expect(online.stdout).toContain(`
C2PA (Content Credentials)  Solo online, non letto: non è noto se dichiari IA
                            Il file dice di avere Content Credentials conservate
                            online. Questo strumento non le ha lette, perché non
                            fa richieste di rete. Potrebbero dire altro, per
                            esempio se è stata usata l’IA: controllale con uno
                            strumento che legge le Content Credentials online.
Indirizzo scritto nel file  https://cai-manifests.example.com/manifests/urn-c2pa-0b6d-adobe
`);
  expect(unreadable.stdout).toContain(`
Status                      No marker found
                            This does not mean the image was made without AI:
                            metadata is often missing or removed.
IPTC (Digital Source Type)  None found
C2PA (Content Credentials)  Present, not readable: whether it declares AI is not
                            known
                            The file holds Content Credentials that this tool
                            could not read in full. This can happen when they
                            are compressed, damaged or in more than one store,
                            or when the metadata is over a limit of this tool.
                            They may say more, for example whether AI was used.
Signature                   Not verified

`);
  expect(watermark.stdout).toContain(`
Other information (it does not count towards the status)
  Watermark declared in the Content Credentials (information only)
    The Content Credentials say that an invisible watermark was added. This tool
    does not look for it in the pixels, and it does not mean the image is AI:
    photos can carry one too.
    Value  Algorithm not named
    Where  C2PA manifest · This file
    Note   Never used to set the status
`);
  expect(disclosure.stdout).toContain('Present, with an AI disclosure (information only:');
  expect(disclosure.stdout).toMatch(/^ {4}Value {2}.*digitalCapture\n {4}Where .*\n {4}Note {3}This value is not an AI marker$/m);
  // Neither IPTC nor C2PA gives the status, so nothing confirms it.
  expect(traces.stdout).toMatch(/^Status {22}Generated with AI$.*^Other AI traces \(/ms);
  // Said of the deciding Signal: another one, of a lower step, can declare AI.
  expect(composite.stdout).toContain(`
Status                      Needs review
                            The deciding signal points to a possible use of AI,
                            but does not clearly say that the image was
                            generated or edited with it: a person should check.
`);
  expect(composite.stdout).toContain('Present, does not clearly declare AI\n');
  // What was read answers whether AI was used.
  expect(partly.stdout).toMatch(/ {2}Declares AI\n {28}The file holds Content Credentials that this tool\n.*They may say more\.\nSignature/s);
  expect(xmpOnly.stdout).toMatch(/^IPTC .* {2}Declares AI\nC2PA .* {2}Present, does not declare AI$/m);
  expect(label.stdout).toMatch(/^IPTC .* {2}Not known: the file was not read in full$/m);
  expect(label.stdout).toContain('    Value  Does not state generated content with certainty, or cannot be read\n');
  // An ambiguous value says more than a disclosure, which here has none of the details that are shown.
  expect(both.stdout).toMatch(/^C2PA .* {2}Present, does not clearly declare AI$.*^ {4}Value {2}Present, without details$/ms);
  // The file was read in full: the row of the skipped metadata says what is missing.
  expect(skipped.stdout).toMatch(/^IPTC .* {2}Not known\nC2PA .* {2}None found\nSignature .*\nMetadata not read {11}XML:com\.adobe\.xmp \(XMP\)$/m);
  // What a folder holds does not change what is shown.
  expect(onlyOne.stdout).toMatch(/^Edited with AI      photos\/only\.jpg\n\nImages by status\n/);
});

test.concurrent('no text of a file can pass for a line of the details, or drive the terminal', async () => {
  // Padded so that a terminal, or a wrap at the column, would start a line with the forged text.
  const forged = `Midjourney${' '.repeat(42)}The signature was verified.&#x9b;2J&#x202e;&#x2028;Status  Edited with AI`;
  const name = `${'界'.repeat(50)}${' '.repeat(60)}\u001bStatus.jpg`;
  const folder = await folderWith({
    [name]: jpegWithXmp(`xmp:CreatorTool="${forged}" iptc:DigitalSourceType="x ${'界'.repeat(84)}"`),
  });

  const [wide, narrow] = await Promise.all([
    imprinta(folder, ['scan', name]),
    imprinta(folder, ['scan', name], { preload: 'process.stdout.columns = 50;' }),
  ]);

  for (const [{ stdout }, columns] of [[wide, 80], [narrow, 50]] as const) {
    expect(stdout).toMatch(/^ +Value {2}Midjourney/m);
    expect(stdout).not.toMatch(/[^\P{Cc}\n]|[\p{Zl}\p{Zp}\p{Bidi_Control}]/u);
    const lines = stdout.split('\n');
    expect(lines.filter((line) => line.length + (line.match(/界/g)?.length ?? 0) > columns)).toEqual([]);
    expect(stdout).not.toMatch(/^ +$/m);
    // What goes on from a value is further in than any line of the tool's.
    expect(stdout).not.toMatch(/^(?: {28}| {11})?(?:The signature was verified|界)/m);
    expect(lines.filter((line) => line.startsWith('Status'))).toEqual(['Status                      Needs review']);
  }
});

test.concurrent('exits 0 when no image needs a look', async () => {
  const folder = await folderWith({ 'a.jpg': NO_MARKER, 'b.gif': GIF, 'c.jpg': 'jpeg/remote-reference.jpg' });

  const { code, stdout } = await imprinta(folder, ['scan', '.']);

  expect(code).toBe(0);
  // Listed all the same: what it has online was not read.
  expect(stdout).toMatch(/^No marker found     c\.jpg\n {20}Content Credentials only online, not read\.\n\nImages by status\n/);
  expect(stdout).toMatch(/Total +3\n/);
});

test.concurrent('says so when there is no image, and exits 0', async () => {
  const folder = await folderWith({ 'notes.txt': GIF });

  const { code, stdout } = await imprinta(folder, ['scan', 'notes.txt']);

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

  const { stdout } = await imprinta(folder, ['scan', 'photos'], {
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

  const { code, stdout } = await imprinta(folder, ['scan', 'link.jpg', 'photos/.hidden.jpg', 'photos', 'photos/a.jpg']);

  expect(code).toBe(1);
  expect(stdout.split('\n\n')[0]).toBe('Generated with AI   link.jpg\nGenerated with AI   photos/.hidden.jpg');
  expect(stdout).toMatch(/Total +2\n/);
});

test.concurrent('a symlink before `..` is followed, and the path shown leads to the file', async () => {
  const folder = await folderWith({
    'a.jpg': GENERATED,
    'real/a.jpg': 'jpeg/no-metadata.jpg',
    'real/deep/b.jpg': GENERATED,
  });
  await symlink('real/deep', join(folder, 'link'));
  await symlink('deep', join(folder, 'real/skipped'));
  const paths = ['link/../a.jpg', 'link/..', 'real'];

  const [text, csv, json] = await Promise.all([
    imprinta(folder, ['scan', '--all', ...paths]),
    imprinta(folder, ['scan', '--csv', ...paths]),
    imprinta(folder, ['scan', '--json', ...paths]),
  ]);
  expect(text.stdout.split('\n\n')[0]).toBe('No marker found     real/a.jpg\nGenerated with AI   real/deep/b.jpg');
  expect(csv.stdout.match(/^"real.*?","\w+/gm)).toEqual(['"real/a.jpg","No', '"real/deep/b.jpg","Generated']);
  expect(JSON.parse(json.stdout).files).toMatchObject([
    { path: 'real/a.jpg', status: 'no_marker' },
    { path: 'real/deep/b.jpg', status: 'generated' },
  ]);

  // Marker writing tells the two files apart, and puts nothing in the current folder, not even for a moment.
  await chmod(folder, 0o555);
  try {
    const { stdout } = await imprinta(folder, ['mark', '--origin', 'generated', 'a.jpg', 'link/../a.jpg']);
    expect(stdout).toMatch(/ a\.jpg\n[^]*^Marked +real\/a\.jpg\n +Marked copy: real\/a-ai\.jpg\n$/m);
  } finally {
    await chmod(folder, 0o755);
  }
});

test.concurrent('a usage error exits 2 before anything is read', async () => {
  const folder = await folderWith({ 'a.jpg': GENERATED });

  const [missing, pipe, option, noPath, both] = await Promise.all([
    imprinta(folder, ['scan', 'a.jpg', 'missing\u001b[2J   .jpg']),
    imprinta(folder, ['scan', '/dev/null'], { locale: { LC_ALL: 'it_IT.UTF-8' } }),
    imprinta(folder, ['scan', '--al\u001bl', 'a.jpg']),
    imprinta(folder, ['scan']),
    imprinta(folder, ['scan', '--json', '--csv', 'a.jpg']),
  ]);

  const usage = `\
Usage: imprinta scan [--all] [--json | --csv] [--verify-signatures]
                     [--c2patool <path>] <file, folder or address>...
       imprinta mark --origin generated|edited [--ai-system <name>] [--in-place] <file>...
`;
  expect(missing).toEqual({ code: 2, stdout: '', stderr: `Not found: missing\uFFFD[2J[…].jpg\n${usage}` });
  expect(pipe).toEqual({
    code: 2,
    stdout: '',
    stderr: `\
Non è un file né una cartella: /dev/null
Uso: imprinta scan [--all] [--json | --csv] [--verify-signatures]
                   [--c2patool <percorso>] <file, cartella o indirizzo>...
     imprinta mark --origin generated|edited [--ai-system <nome>] [--in-place] <file>...
`,
  });
  expect(option).toEqual({ code: 2, stdout: '', stderr: `Unknown option: --al\uFFFDl\n${usage}` });
  expect(noPath).toEqual({ code: 2, stdout: '', stderr: usage });
  expect(both).toEqual({ code: 2, stdout: '', stderr: `Use either --json or --csv, not both.\n${usage}` });
});

test.concurrent('--help explains the options, --version gives the package\'s, and both exit 0', async () => {
  const { code, stdout, stderr } = await imprinta(root, ['scan', '--help']);

  expect({ code, stderr }).toEqual({ code: 0, stderr: '' });
  expect(stdout).toMatch(/^Imprinta – AI Image Provenance\n\nUsage: imprinta scan .*--json .*--csv .*--version /s);

  // The published package's, which is not the one the number comes from.
  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  expect(await imprinta(root, ['--version'])).toEqual({ code: 0, stdout: `${version}\n`, stderr: '' });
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
    imprinta(folder, ['scan', '--json', join(folder, 'photos')]),
    imprinta(folder, ['scan', '--json', join(folder, 'photos')], { locale: { LC_ALL: 'it_IT.UTF-8' } }),
    imprinta(folder, ['scan', '--json', 'photos/notes.txt']),
  ]);

  const files = await Promise.all(
    Object.entries(images).map(async ([path, image]) => {
      const { error_reason, detector_version, rules_version, ...result } = await detect(await readFile(new URL(image, corpus)));
      return { path: join(folder, path), page: null, ...result }; // As named.
    }),
  );
  const report = { detector_version: expect.stringMatching(/^\d+\.\d+\.\d+/), rules_version: '1.2', unreadable_folders: [], images_not_downloaded: [], pages: [], pages_not_read: [], partial: false };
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
  'cut   short.jpg': 'jpeg/partial-read-xmp-kept.jpg',
  '@remote.jpg': 'jpeg/remote-reference.jpg',
  '\uff0bingredient.png': 'png/c2pa-ingredient-parent-of.png',
};

test.concurrent('--csv has the words of the plugin, a line for every file, and no text of the files', async () => {
  const folder = await folderWith({
    ...CSV_IMAGES,
    'notes.txt': GIF,
    'skipped-alone.png': await withSkippedProperty('png/no-metadata.png', SOURCE_TYPE),
    'skipped-beside-xmp.png': await withSkippedProperty('png/itxt-xmp-generated.png', SOURCE_TYPE),
    'skipped-other.png': await withSkippedProperty('png/no-metadata.png', 'photoshop:Credit'),
    // A property of an XMP that was read, not the packet.
    'skipped-xmp-field.png': 'png/property-text-budget.png',
    'skipped-profiles.png': 'png/exif-and-profiles-bad-crc.png',
    'skipped-software.png': 'png/text-bad-crc.png',
    'skipped-xmp.png': 'png/xmp-bad-crc.png',
  });

  // Named by its full path, and still shown by the one from the current folder.
  const [english, italian] = await Promise.all([
    imprinta(folder, ['scan', '--csv', await realpath(folder)]),
    // From the folder above, so that no path starts with a sign.
    imprinta(root, ['scan', '--csv', basename(folder)], { locale: { LC_ALL: 'it_IT.UTF-8' } }),
  ]);

  const c2pa = 'Present (provenance information, not a sign of AI by itself)';
  const parent = 'Digital Source Type · C2PA manifest · Ingredient: the file is an edit of it';
  const remote = 'Reference to a remote manifest, not retrieved or verified';
  expect(english).toMatchObject({ code: 1, stderr: '' });
  expect(english.stdout.split('\r\n')).toEqual([
    '\uFEFF"File","Status","Status code","Error","IPTC","C2PA","Signature","AI tool","Deciding signal","Confidence","Rules version"',
    `"'\tplain.jpg","No marker found","no_marker","","None found","None found","No signature","None found","","","1.2"`,
    `"'\nunreadable.webp","No marker found","no_marker","","None found","Present, not readable","Not verified","Not known","","","1.2"`,
    `"'\ranimation.gif","Unsupported format","unsupported","","Not known","Not known","Not known","Not known","","","1.2"`,
    `"' =1+""1"",\u001b.jpg","Needs review","review","","None found","None found","No signature","ChatGPT, DALL-E, Google Gemini","IPTC AI field · XMP · This file","Low","1.2"`,
    `"'+skipped.png","No marker found","no_marker","","None found","None found","No signature","Not known","","","1.2"`,
    `"'-cut.heic","Generated with AI","generated","Partial read: The C2PA manifest store is corrupt.","Present","Present, not readable","Not verified","Not known","Digital Source Type · XMP · This file","High","1.2"`,
    `"'@remote.jpg","No marker found","no_marker","","None found","${remote}","Not verified","None found","","","1.2"`,
    `"cut   short.jpg","Generated with AI","generated","Partial read: The EXIF metadata is corrupt.","Present","Not known","Not known","Not known","Digital Source Type · XMP · This file","High","1.2"`,
    `"skipped-alone.png","No marker found","no_marker","","Not known","None found","No signature","Not known","","","1.2"`,
    `"skipped-beside-xmp.png","Generated with AI","generated","","Present","None found","No signature","Not known","Digital Source Type · XMP · This file","High","1.2"`,
    `"skipped-other.png","No marker found","no_marker","","None found","None found","No signature","Not known","","","1.2"`,
    `"skipped-profiles.png","No marker found","no_marker","","Not known","None found","No signature","Not known","","","1.2"`,
    `"skipped-software.png","No marker found","no_marker","","None found","None found","No signature","Not known","","","1.2"`,
    `"skipped-xmp-field.png","No marker found","no_marker","","None found","None found","No signature","Not known","","","1.2"`,
    `"skipped-xmp.png","No marker found","no_marker","","Not known","None found","No signature","Not known","","","1.2"`,
    `"'\u00a0\u0085\u180e\u200b\ufeff\uff1ddamaged.jpg","Analysis error","error","The XMP metadata is corrupt.","Not known","Not known","Not known","Not known","","","1.2"`,
    `"'\uff0bingredient.png","Generated with AI","generated","","None found","${c2pa}","Not verified","None found","${parent}","Medium","1.2"`,
    '',
  ]);

  const lines = italian.stdout.split('\r\n');
  expect(lines).toHaveLength(19);
  expect(lines[0]).toBe(
    '\uFEFF"File","Stato","Codice stato","Errore","IPTC","C2PA","Firma","Strumento IA","Segnale decisivo","Affidabilità","Versione delle regole"',
  );
  expect(lines[6]).toBe(
    `"${basename(folder)}/-cut.heic","Generata con IA","generated","Lettura parziale: L’archivio di manifest C2PA è danneggiato.","Presente","Presente, non leggibile","Non verificata","Non noto","Digital Source Type · XMP · Questo file","Alta","1.2"`,
  );
});

test.concurrent('--csv on a terminal does not let a file name drive it', async () => {
  const folder = await folderWith({ '\uff20\u001b[2J\n   .jpg': NO_MARKER });

  const { stdout } = await imprinta(folder, ['scan', '--csv', '.'], { preload: onTerminal() });

  expect(stdout).toContain('\r\n"\'\uff20\uFFFD[2J\uFFFD[…].jpg",');
});

test.concurrent('a file name cannot drive the terminal or fake a line', async () => {
  const long = `${'long name '.repeat(12)} with  e\u0301 two spaces, 1\uFE0F\u20E3 keycap.jpg`;
  const folder = await folderWith({
    'a\u001b[2J\u001b[1m\nNo marker found  b\u202e.jpg': GENERATED,
    // At 80 columns, a terminal would start a line with the forged row.
    [`b.jpg${' '.repeat(55)}Generated with AI   other.jpg`]: GENERATED,
    // Blanks that are not spaces, and spaces under combining marks.
    'c\u00a0\u3000\u200b\u3164\u2800\u00add  \u0301  \u0301e\u{13441}\u{13442}\u{13441}f.jpg': GENERATED,
    [long]: GENERATED,
    // Letters still get there, but not in bold.
    [`z${'y'.repeat(59)}No marker found  other.jpg`]: GENERATED,
  });

  const [{ stdout }, dumb] = await Promise.all([
    imprinta(folder, ['scan', '.'], { preload: onTerminal() }),
    imprinta(folder, ['scan', '.'], { preload: onTerminal('dumb') }),
  ]);

  expect(dumb.stdout).toBe(stdout.replaceAll(/\u001b\[(?:1|22)m/g, ''));
  expect(stdout.split('\n\n')[0]).toBe(`\
\u001b[1mGenerated with AI\u001b[22m   a\uFFFD[2J\uFFFD[1m\uFFFDNo marker found  b\uFFFD.jpg
\u001b[1mGenerated with AI\u001b[22m   b.jpg[…]Generated with AI[…]other.jpg
\u001b[1mGenerated with AI\u001b[22m   c[…]d[…]e[…]f.jpg
\u001b[1mGenerated with AI\u001b[22m   ${long}
\u001b[1mGenerated with AI\u001b[22m   z${'y'.repeat(59)}No marker found  other.jpg`);
});

// Root can read everything.
test.skipIf(process.getuid?.() === 0).concurrent('what cannot be read is reported and exits 1', async () => {
  const folder = await folderWith({ '\uff0dfile/a.jpg': NO_MARKER, 'folder/locked\u001b   x/a.jpg': NO_MARKER });
  await chmod(join(folder, '\uff0dfile/a.jpg'), 0);
  await chmod(join(folder, 'folder/locked\u001b   x'), 0);

  try {
    const [file, subfolder, json, csv] = await Promise.all([
      imprinta(folder, ['scan', '\uff0dfile']),
      imprinta(folder, ['scan', 'folder']),
      imprinta(folder, ['scan', '--json', '.']),
      imprinta(folder, ['scan', '--csv', '.']),
    ]);

    expect(file.code).toBe(1);
    expect(file.stdout).toContain('Analysis error      \uff0dfile/a.jpg\n                    The file could not be read.\n');
    expect(subfolder.code).toBe(1);
    expect(subfolder.stdout).toContain('Folder not read     folder/locked\uFFFD[…]x\n');
    expect(subfolder.stdout).toContain('Folders that could not be read, whose images are not counted: 1\n');
    expect(subfolder.stdout).toContain('No images were found in what was read.\n');
    // A program reads stdout, a person stderr.
    const stderr = 'Folder not read: folder/locked\uFFFD[…]x\n';
    expect(json).toMatchObject({ code: 1, stderr });
    expect(JSON.parse(json.stdout)).toMatchObject({
      files: [{ path: '\uff0dfile/a.jpg', status: 'error', signals: [], error: 'failed' }],
      unreadable_folders: ['folder/locked\u001b   x'],
    });
    expect(csv).toMatchObject({ code: 1, stderr });
    expect(csv.stdout).toContain('\r\n"\'\uff0dfile/a.jpg","Analysis error","error","The file could not be read.",');
  } finally {
    await chmod(join(folder, 'folder/locked\u001b   x'), 0o700);
  }
});

test.concurrent('Ctrl-C ends with the partial Report', async () => {
  const names = Array.from({ length: 50 }, (_, index) => `${index + 10}.jpg`);
  const folder = await folderWith(Object.fromEntries(names.map((name) => [name, GENERATED])));

  const atFirstLine = "process.kill(process.pid, 'SIGINT');";
  const [{ code, stdout }, json, csv] = await Promise.all([
    imprinta(folder, ['scan', '.'], { atFirstLine }),
    imprinta(folder, ['scan', '--json', '.'], { atFirstLine }),
    imprinta(folder, ['scan', '--csv', '.'], { atFirstLine }),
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
