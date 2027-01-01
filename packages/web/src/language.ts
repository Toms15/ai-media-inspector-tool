import { createContext, useContext } from 'react';
import { TEXTS, type Language, type Texts } from '@imprinta/report';

/** Named after the tool, because the other pages of the same site share the storage. */
const KEY = 'imprinta-language';

/** The texts in the language the page is shown in. */
export const TextsContext = createContext<Texts>(TEXTS.en);

export function useTexts(): Texts {
  return useContext(TextsContext);
}

/** Only what a person has chosen. public/start.js reads it at the main address, where it wins over the browser's language. */
export function rememberLanguage(language: Language): void {
  try {
    localStorage.setItem(KEY, language);
  } catch {
    // Blocked or full: the choice holds until the page is closed.
  }
}
