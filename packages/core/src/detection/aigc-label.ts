import { trimAscii } from '../domain/text.ts';
import type { AigcLabel } from '../domain/vocabulary.ts';
import { asciiView, MAX_FIELD_LENGTH, MAX_JSON_NESTING } from './generation-parameters.ts';
import { parseStrictJson } from './strict-json.ts';

/*
 * Reads what an AIGC label (GB 45438-2025) says from its JSON text (plugin ADR
 * 0016). XMP holds the label's object itself; EXIF `UserComment` and PNG text
 * hold it one level deeper, under the key `AIGC`. Each function answers only
 * `generated` or `uncertain`, so that the text, which holds the provider's
 * codes, goes no further.
 */

/** Most labels read from one XMP packet, and from the PNG text of one file. */
export const MAX_LABELS = 8;

/** The key around the label outside XMP. */
const WRAPPER = 'AIGC';

/** The keys that lead to the value that decides. */
const XMP_PATH = ['Label'];
const WRAPPED_PATH = [WRAPPER, 'Label'];

/** The label in the text of the XMP property, whole or cut anywhere past the cap; null when it is blank. */
export function readXmpLabel(text: string): AigcLabel | null {
  // A character takes at least one byte, so this is enough to tell a text over the cap.
  const bytes = new TextEncoder().encode(text.slice(0, MAX_FIELD_LENGTH + 1));
  return readLabel(bytes.subarray(0, MAX_FIELD_LENGTH), bytes.length > MAX_FIELD_LENGTH, XMP_PATH);
}

/** The label in a PNG text of its own keyword; null when it is blank. `cut` says that it is only the start. */
export function readPngLabel(text: Uint8Array, cut: boolean): AigcLabel | null {
  return readLabel(text, cut, WRAPPED_PATH);
}

/**
 * The label in an EXIF `UserComment`, in UTF-8. That is a general field, so it
 * is null unless the text is a JSON object with the key `AIGC`, even a damaged
 * or cut one.
 */
export function readUserCommentLabel(text: Uint8Array, cut: boolean): AigcLabel | null {
  const view = trimAscii(asciiView(text));
  if (!view.startsWith('{')) return null;

  const object = cut ? null : parseJson(text);
  const isLabel = object === null ? walkMembers(view, 1).wrappers > 0 : member(object, WRAPPER) !== undefined;
  return isLabel ? readPngLabel(text, cut) : null;
}

/** Only a `Label` of exactly 1, string or number, is certain. */
function readLabel(text: Uint8Array, cut: boolean, path: readonly string[]): AigcLabel | null {
  const view = trimAscii(asciiView(text));
  if (view === '' && !cut) return null;

  // Cut, the text is parsed one character per byte: that changes only text outside ASCII, which decides nothing.
  let value = cut ? parseJsonText(closeCutObject(view, path.length)) : parseJson(text);
  for (const key of path) value = member(value, key);

  return value === 1 || (typeof value === 'string' && trimAscii(value) === '1') ? 'generated' : 'uncertain';
}

/** The value under a key of a JSON object; undefined when there is none. */
function member(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null || !Object.hasOwn(value, key)) return undefined;
  return (value as Readonly<Record<string, unknown>>)[key];
}

/**
 * The JSON value a text holds, or null. Bytes that are not UTF-8 are replaced
 * (PNG `tEXt` is Latin-1), so that they cannot hide the `Label` beside them.
 */
function parseJson(text: Uint8Array): unknown {
  return parseJsonText(trimAscii(new TextDecoder('utf-8', { ignoreBOM: true }).decode(text)));
}

function parseJsonText(json: string): unknown {
  try {
    return parseStrictJson(json, MAX_JSON_NESTING);
  } catch {
    // The error is dropped, since its message can quote the text.
    return null;
  }
}

/**
 * A cut object up to the last comma between members at the depth of `Label` or
 * above, closed there. It is empty, which is no JSON, when what is left could
 * mislead: the wrapper is not there exactly once, or a `Label` begins after
 * that comma. An array left open gets the wrong bracket, and does not parse.
 */
function closeCutObject(text: string, labelDepth: number): string {
  const { wrappers, lastComma, commaDepth, lastLabel } = walkMembers(text, labelDepth);
  if (lastLabel > lastComma || (labelDepth > 1 && wrappers !== 1)) return '';
  return text.slice(0, lastComma) + '}'.repeat(commaDepth);
}

interface Members {
  /** How many times the wrapper is a key of the outermost object. */
  readonly wrappers: number;
  /** Where the last comma at the depth of `Label` or above is, and at what depth; 0 for none. */
  readonly lastComma: number;
  readonly commaDepth: number;
  /** Where the last `Label` at its depth is; 0 for none. */
  readonly lastLabel: number;
}

/**
 * One JSON token: a whole string, a punctuation mark or a bare value. Each part
 * of a string can start in one way only, so a string that does not end takes
 * linear time to refuse.
 */
const TOKEN = /[\t-\r ]*("(?:[^"\\]|\\[^])*"|[{}[\]:,]|[^\t-\r "{}[\]:,]+)/y;

/** Walks the tokens of a cut or damaged JSON object, without judging its syntax, up to a string that does not end. */
function walkMembers(text: string, labelDepth: number): Members {
  let wrappers = 0;
  let lastComma = 0;
  let commaDepth = 0;
  let lastLabel = 0;
  let depth = 0;
  /** A key, if it is a quoted string and a colon follows it. */
  let previous = '';

  TOKEN.lastIndex = 0;
  for (let match = TOKEN.exec(text); match; match = TOKEN.exec(text)) {
    const token = match[1] ?? '';
    if (token === '{' || token === '[') depth++;
    else if (token === '}' || token === ']') depth--;
    else if (depth > 0 && depth <= labelDepth) {
      if (token === ',') {
        lastComma = TOKEN.lastIndex - 1;
        commaDepth = depth;
      } else if (token === ':' && previous.startsWith('"')) {
        if (depth === 1 && isKey(previous, WRAPPER)) wrappers++;
        if (depth === labelDepth && isKey(previous, 'Label')) lastLabel = TOKEN.lastIndex;
      }
    }
    previous = token;
  }
  return { wrappers, lastComma, commaDepth, lastLabel };
}

/** Whether a JSON string, as written with its quotes, is that key. An ASCII letter can also be written as an escape. */
function isKey(written: string, key: string): boolean {
  const text = written.replace(/\\u00([\da-fA-F]{2})/g, (_, code: string) => String.fromCharCode(parseInt(code, 16)));
  return text === `"${key}"`;
}
