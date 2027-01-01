import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { DETECTOR_VERSION } from '@imprinta/core';
import { TEXTS, TOOL_NAME, type Language } from '@imprinta/report';
import { runnerImport, type HtmlTagDescriptor, type Plugin } from 'vite';
import { FOLDERS, SEARCH_CONSOLE_CODE, SITE } from './src/site.ts';

const ENGLISH = fileURLToPath(new URL('index.html', import.meta.url));
/** There is no such file: it is index.html, with its own language. */
const ITALIAN = fileURLToPath(new URL('it/index.html', import.meta.url));
const RENDERER = fileURLToPath(new URL('src/prerender.tsx', import.meta.url));

const LOCALES: Readonly<Record<Language, string>> = { en: 'en_US', it: 'it_IT' };

/**
 * Makes the page of each language from index.html: its text, rendered here from
 * the same components and texts that the browser then takes over, and what
 * search engines and shared links read.
 */
export function languagePages(): Plugin {
  const load = () => runnerImport<typeof import('./src/prerender.tsx')>(RENDERER);
  /** Loaded once for the pages of a build. */
  let loaded: ReturnType<typeof load> | undefined;
  return {
    name: 'language-pages',
    config: () => ({ build: { rolldownOptions: { input: [ENGLISH, ITALIAN] } } }),
    resolveId: (id) => (id === ITALIAN ? id : null),
    load: (id) => (id === ITALIAN ? readFile(ENGLISH, 'utf8') : null),
    configureServer(server) {
      server.middlewares.use('/it/', (request, response, next) => {
        if (!/^\/(index\.html)?(\?|$)/.test(request.url ?? '')) return next();
        readFile(ENGLISH, 'utf8')
          .then((html) => server.transformIndexHtml('/it/index.html', html))
          .then((html) => response.setHeader('Content-Type', 'text/html').end(html))
          .catch(next);
      });
    },
    transformIndexHtml: {
      // Before Vite gives the scripts and the styles their addresses, from where each page is.
      order: 'pre',
      async handler(template, { path, server }) {
        const language = path.startsWith('/it/') ? 'it' : 'en';
        // The dev server has the sources as they are now.
        const { module } = await (server ? load() : (loaded ??= load()));
        let html = template;
        const fill = (place: string, content: string) => {
          if (!html.includes(place)) throw new Error(`index.html has no ${place}`);
          html = html.replace(place, () => content);
        };
        fill('<html lang="en">', `<html lang="${language}">`);
        fill('<title></title>', `<title>${titleOf(language)}</title>`);
        fill('<div id="root"></div>', `<div id="root">${module.prerender(language)}</div>`);
        // After what is there: the encoding and the policy come first.
        return { html, tags: headOf(language).map((tag) => ({ ...tag, injectTo: 'head' })) };
      },
    },
  };
}

function titleOf(language: Language): string {
  return `${TEXTS[language].page.about.title} · ${TOOL_NAME}`;
}

function headOf(language: Language): HtmlTagDescriptor[] {
  const { about, opening } = TEXTS[language].page;
  const address = SITE + FOLDERS[language];
  const title = titleOf(language);
  const image = `${SITE}preview-${language}.png`;
  const imageText = `${TOOL_NAME}. ${opening.lead}`;
  const others = (Object.keys(FOLDERS) as Language[]).filter((other) => other !== language);

  const meta = (attribute: 'name' | 'property', values: Readonly<Record<string, string>>): HtmlTagDescriptor[] =>
    Object.entries(values).map(([name, content]) => ({ tag: 'meta', attrs: { [attribute]: name, content } }));
  const link = (attrs: Readonly<Record<string, string>>): HtmlTagDescriptor => ({ tag: 'link', attrs });

  return [
    ...meta('name', { description: about.description }),
    ...(SEARCH_CONSOLE_CODE === null ? [] : meta('name', { 'google-site-verification': SEARCH_CONSOLE_CODE })),
    link({ rel: 'canonical', href: address }),
    ...Object.entries(FOLDERS).map(([hreflang, folder]) => link({ rel: 'alternate', hreflang, href: SITE + folder })),
    link({ rel: 'alternate', hreflang: 'x-default', href: SITE }),
    // Only whoever shows a preview of a shared link loads the image: the page does not.
    ...meta('property', {
      'og:type': 'website',
      'og:site_name': TOOL_NAME,
      'og:title': title,
      'og:description': about.description,
      'og:url': address,
      'og:locale': LOCALES[language],
    }),
    ...others.flatMap((other) => meta('property', { 'og:locale:alternate': LOCALES[other] })),
    ...meta('property', {
      'og:image': image,
      'og:image:type': 'image/png',
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:alt': imageText,
    }),
    ...meta('name', {
      'twitter:card': 'summary_large_image',
      'twitter:title': title,
      'twitter:description': about.description,
      'twitter:image': image,
      'twitter:image:alt': imageText,
    }),
    {
      tag: 'script',
      attrs: { type: 'application/ld+json' },
      // Only what is true: there are no ratings or reviews.
      children: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: TOOL_NAME,
        url: address,
        description: about.description,
        image,
        inLanguage: language,
        applicationCategory: 'UtilitiesApplication',
        softwareVersion: DETECTOR_VERSION,
        isAccessibleForFree: true,
        license: 'https://github.com/Toms15/imprinta-tool/blob/main/LICENSE',
      }).replaceAll('<', '\\u003c'),
    },
  ];
}
