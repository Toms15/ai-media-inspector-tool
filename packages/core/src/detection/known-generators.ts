import { cutUtf8, decodeUtf8OrLatin1, trimBytes } from '../domain/text.ts';
import { asciiView } from './generation-parameters.ts';
import { foldCase, inAnyCase, wholeWords } from './whole-words.ts';

/**
 * Names of AI image generators, looked for in the fields that state the
 * software used. Those fields give context, so some of the names are ordinary
 * words elsewhere (plugin ADR 0016). The list is the plugin's.
 */
const KNOWN_GENERATORS = [
  'Automatic1111',
  'ChatGPT',
  'ComfyUI',
  'DALL-E',
  'DALL·E',
  'Firefly',
  'FLUX',
  'Fooocus',
  'Gemini',
  'GPT-4o',
  'gpt-image',
  'Grok',
  'Ideogram',
  'Imagen',
  'InvokeAI',
  'Kling',
  'Leonardo.Ai',
  'Midjourney',
  'NovelAI',
  'OpenAI',
  'Recraft',
  'Runway',
  'RunwayML',
  'SD.Next',
  'Seedream',
  'Stable Diffusion',
];

/** Longest start of a field searched, in UTF-8 bytes. */
const MAX_SEARCHED_LENGTH = 1024;

const ENTRIES: ReadonlyMap<string, string> = new Map(KNOWN_GENERATORS.map((name) => [foldCase(name), name]));
const PATTERN = wholeWords(...KNOWN_GENERATORS.map(inAnyCase));

/** The known generators a field names, each once, in the order they are met and as the list writes them. */
export function findKnownGenerators(field: string): string[] {
  const found = new Set<string>();
  for (const [name] of cutUtf8(field, MAX_SEARCHED_LENGTH).matchAll(PATTERN)) {
    const entry = ENTRIES.get(foldCase(name));
    if (entry !== undefined) found.add(entry);
  }
  return [...found];
}

/**
 * The trimmed value of a field that is whole and may be UTF-8 or Latin-1
 * (plugin ADR 0016). Only the start is decoded, as far as it is searched or
 * kept, since decoding every byte of a hostile file is slow. The rest has one
 * character per byte, enough to tell two values apart.
 */
export function decodeField(bytes: Uint8Array): string {
  const value = trimBytes(bytes);
  // Decoding never shortens text. A character of 4 bytes with 2 of them within the length searched ends 2 bytes past
  // it, and cut there its first byte would be read as a letter, joined to a name before it. With 1 byte within, that
  // letter takes 2 bytes and falls outside too.
  const end = MAX_SEARCHED_LENGTH + 2;
  return decodeUtf8OrLatin1(value.subarray(0, end)) + asciiView(value.subarray(end));
}
