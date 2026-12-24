import { Damage } from './damage.ts';

/* The ASCII bytes that matter when the items of a JSON document are counted. */
const QUOTE = 0x22;
const COMMA = 0x2c;
const LIST_START = 0x5b;
const BACKSLASH = 0x5c;
const MAP_START = 0x7b;

/** Text from UTF-8 bytes. Any that are not UTF-8 throw, and a byte order mark stays, so that JSON refuses it. */
export function strictUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
}

/**
 * Parses JSON as strictly as the plugin's parser, which also refuses an
 * escaped surrogate with no pair, even in a value that a repeated key
 * replaces. More than `maxNesting` objects and arrays inside one another are
 * Damage. The caller drops any other error, since its message can quote the
 * text.
 */
export function parseStrictJson(text: string, maxNesting: number): unknown {
  if (isNestedTooDeep(text, maxNesting)) throw new Damage('over_limit');
  if (hasLoneSurrogate(text)) throw new SyntaxError('Half of a surrogate pair');
  return JSON.parse(text);
}

/**
 * Whether JSON holds more than `maxItems` items: the bytes `[`, `{` and `,`
 * outside strings, in the document as it is in the file (plugin ADR 0009). So
 * `[]` and `[1]` are 1 item, and `{"a":[],"b":0}` is 3. Nothing else is
 * checked: malformed JSON gets some count too. The scan stops at the first
 * item over the cap.
 */
export function hasMoreItems(json: Uint8Array, maxItems: number): boolean {
  let items = 0;
  let inString = false;
  for (let index = 0; index < json.length; index++) {
    const byte = json[index];
    if (byte === QUOTE) inString = !inString;
    else if (inString) index += byte === BACKSLASH ? 1 : 0;
    else if ((byte === LIST_START || byte === MAP_START || byte === COMMA) && ++items > maxItems) return true;
  }
  return false;
}

/** Checked before parsing, so that the depth a file asks for never reaches the parser's stack. */
function isNestedTooDeep(json: string, maxNesting: number): boolean {
  let depth = 0;
  let inString = false;
  for (let index = 0; index < json.length; index++) {
    const character = json[index];
    if (character === '"') inString = !inString;
    else if (inString) index += character === '\\' ? 1 : 0;
    else if (character === '{' || character === '[') depth++;
    else if (character === '}' || character === ']') depth--;
    if (depth > maxNesting) return true;
  }
  return false;
}

/** Whether a `\u` escape is half of a surrogate pair. Every escape is matched, so that `\\ud800` is not taken for one. */
function hasLoneSurrogate(json: string): boolean {
  const escapes = /\\(?:u[dD][89abAB][\da-fA-F]{2}\\u[dD][c-fC-F][\da-fA-F]{2}|(u[dD][89a-fA-F])|[^])/g;
  for (const [, half] of json.matchAll(escapes)) if (half !== undefined) return true;
  return false;
}
