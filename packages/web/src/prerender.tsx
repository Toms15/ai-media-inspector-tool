import { renderToString } from 'react-dom/server';
import type { Language } from '@imprinta/report';
import { App } from './app.tsx';

/** The page as it opens in a language, for the HTML. It runs in Node, during the build: see ../language-pages.ts. */
export function prerender(language: Language): string {
  return renderToString(<App firstLanguage={language} />);
}
