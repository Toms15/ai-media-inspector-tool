import type { Language } from '@imprinta/report';

/** Where the page is published, with a slash at the end. Another domain changes only this line. */
export const SITE = 'https://toms15.github.io/imprinta-tool/';

/**
 * The code that Google Search Console gives to prove whose the site is: what its
 * `google-site-verification` tag has as `content`. Null until there is one, and
 * then the page has no such tag. See docs/releasing.md.
 */
export const SEARCH_CONSOLE_CODE: string | null = null;

/** Where the page in each language is, from SITE. English is the main address. */
export const FOLDERS: Readonly<Record<Language, string>> = { en: '', it: 'it/' };

/** From the page in a language to SITE. Relative, so that the page works in any folder. */
export function toSite(from: Language): string {
  return FOLDERS[from] === '' ? './' : '../';
}
