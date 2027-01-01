import type { Language } from '@imprinta/report';

/** Where the page is published, with a slash at the end. Another domain changes this line, and needs its own code below. */
export const SITE = 'https://toms15.github.io/imprinta-tool/';

/**
 * The code that Google Search Console gives to prove whose the site is: what its
 * `google-site-verification` tag has as `content`. It is public, and has to stay
 * for the site to stay verified. See docs/releasing.md.
 */
export const SEARCH_CONSOLE_CODE = 'Jui3fMMBpHSNAUPg7wQZAyd9y6B9zII-gKvnmtMTF-E';

/** Where the page in each language is, from SITE. English is the main address. */
export const FOLDERS: Readonly<Record<Language, string>> = { en: '', it: 'it/' };

/** From the page in a language to SITE. Relative, so that the page works in any folder. */
export function toSite(from: Language): string {
  return FOLDERS[from] === '' ? './' : '../';
}
