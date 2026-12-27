import { createContext, useContext } from 'react';
import { TEXTS, type Texts } from '@ai-media-inspector/report';

/** The texts in the language the page is shown in. */
export const TextsContext = createContext<Texts>(TEXTS.en);

export function useTexts(): Texts {
  return useContext(TextsContext);
}
