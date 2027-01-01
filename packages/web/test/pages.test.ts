import { fileURLToPath } from 'node:url';
import { TEXTS } from '@imprinta/report';
import { build, type Rolldown } from 'vite';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { SITE } from '../src/site.ts';

/** The built files by name, kept in memory: the browser test makes its own on the disk meanwhile. */
const files = new Map<string, string | Uint8Array>();

beforeAll(async () => {
  // Vitest has its own, with which React would be built for development.
  vi.stubEnv('NODE_ENV', 'production');
  // One output, as the configuration asks for.
  const { output } = (await build({
    root: fileURLToPath(new URL('..', import.meta.url)),
    logLevel: 'error',
    build: { write: false, minify: false },
  })) as Rolldown.RolldownOutput;
  for (const file of output) files.set(file.fileName, file.type === 'chunk' ? file.code : file.source);
});
afterAll(() => vi.unstubAllEnvs());

describe.each([
  {
    language: 'en',
    file: 'index.html',
    address: SITE,
    toSite: './',
    title: 'Check whether an image declares AI · Imprinta – AI Image Provenance',
    description:
      'Read the metadata of your images in your browser and find the C2PA, IPTC and XMP markers that declare AI. No file is sent. You can also declare it yourself.',
    headings: [
      '1 Imprinta – AI Image Provenance Find which images declare the use of AI, or declare it yourself.',
      '2 Scan',
      '2 Declare AI',
      '3 1 The image',
      '3 2 The declaration',
      '3 3 The copy',
      '2 How it works',
      '3 Which metadata is read',
      '3 What it cannot tell',
      '3 Declaring AI',
      '3 Checking images from the terminal',
    ],
  },
  {
    language: 'it',
    file: 'it/index.html',
    address: `${SITE}it/`,
    toSite: '../',
    title: 'Controlla se un’immagine dichiara l’IA · Imprinta – AI Image Provenance',
    description:
      'Leggi i metadati delle tue immagini nel browser e trova i marcatori C2PA, IPTC e XMP che dichiarano l’IA. Nessun file viene inviato. Puoi anche dichiararla tu.',
    headings: [
      '1 Imprinta – AI Image Provenance Trova le immagini che dichiarano l’uso dell’IA, o dichiaralo tu.',
      '2 Analizza',
      '2 Dichiara IA',
      '3 1 L’immagine',
      '3 2 La dichiarazione',
      '3 3 La copia',
      '2 Come funziona',
      '3 Quali metadati vengono letti',
      '3 Che cosa non può dire',
      '3 Dichiarare l’IA',
      '3 Controllare le immagini dal terminale',
    ],
  },
] as const)('the HTML in $language', ({ language, file, address, toSite, title, description, headings }) => {
  const html = () => String(files.get(file));
  /** What an attribute holds in each tag that has all of `parts`. */
  const values = (attribute: string, ...parts: string[]) =>
    (html().match(/<[a-z][^>]*>/g) ?? [])
      .filter((tag) => parts.every((part) => tag.includes(part)))
      .map((tag) => new RegExp(` ${attribute}="([^"]*)"`).exec(tag)?.[1]);

  test('has the text of the opening and of "How it works"', () => {
    const { page } = TEXTS[language];
    const body = textOf(html().slice(html().indexOf('<body>')));
    for (const text of [page.opening.lead, page.privacy, page.intro, ...page.howItWorks.read, ...page.howItWorks.limits]) {
      expect(body).toContain(text);
    }
    expect(Array.from(html().matchAll(/<h([1-6])[^>]*>(.*?)<\/h\1>/gs), ([, level, content = '']) => `${level} ${textOf(content)}`)).toEqual(headings);
  });

  test('says what it is, and where it is in each language', () => {
    expect(values('lang', '<html')).toEqual([language]);
    expect(/<title>(.*?)<\/title>/.exec(html())?.[1]).toBe(title);
    expect(values('content', 'name="description"')).toEqual([description]);
    expect(values('content', 'name="google-site-verification"')).toEqual(['Jui3fMMBpHSNAUPg7wQZAyd9y6B9zII-gKvnmtMTF-E']);
    expect(values('href', 'rel="canonical"')).toEqual([address]);
    expect(['en', 'it', 'x-default'].flatMap((name) => values('href', 'rel="alternate"', `hreflang="${name}"`))).toEqual([SITE, `${SITE}it/`, SITE]);
    const data = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/.exec(html())?.[1] ?? '');
    expect(data).toMatchObject({ '@type': 'WebApplication', url: address, description, inLanguage: language });
  });

  test('has a preview for who receives its link', () => {
    expect(values('content', 'property="og:title"')).toEqual([title]);
    expect(values('content', 'property="og:url"')).toEqual([address]);
    expect(values('content', 'name="twitter:card"')).toEqual(['summary_large_image']);
    expect(values('content', 'property="og:image"')).toEqual([`${SITE}preview-${language}.png`]);
  });

  test('loads its files from any folder', () => {
    const loaded = [...values('src', '<script', 'src='), ...values('href', 'rel="stylesheet"')];
    expect(loaded).toHaveLength(3);
    for (const name of loaded) expect(name).toMatch(new RegExp(`^${toSite.replaceAll('.', '\\.')}(start\\.js|assets/[^/]+)$`));
    expect(values('href', 'THIRD-PARTY-NOTICES')).toEqual([`${toSite}THIRD-PARTY-NOTICES.txt`]);
  });
});

/** The text of some HTML of ours, as it is read. */
function textOf(html: string): string {
  return html
    .replace(/<!--.*?-->/gs, '')
    .replace(/<[^>]*>/g, '')
    .replaceAll('&#x27;', '’')
    .replaceAll('&amp;', '&')
    .replace(/\s+/g, ' ')
    .trim();
}
