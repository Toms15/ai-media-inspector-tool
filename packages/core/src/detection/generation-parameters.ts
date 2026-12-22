import { trimAscii } from '../domain/text.ts';

/*
 * Tells generation parameters from ordinary text by their shape (plugin ADR
 * 0016). Each test answers yes or no, so that the text itself, which holds the
 * prompt, goes no further.
 *
 * A PNG keyword of a tool's own is tested on the first bytes of its text. The
 * general fields (EXIF, PNG `Comment`) need a whole structure. One cut at the
 * cap cannot parse as JSON, so it counts by the keys in the bytes read.
 */

/** Most bytes of a general field read to test its shape. */
export const MAX_FIELD_LENGTH = 64 * 1024;

/** Most objects and arrays inside one another in the JSON parsed. The plugin's depth of 64 also counts the values in them. */
const MAX_JSON_NESTING = 63;

const isNotBlank = (head: string): boolean => head !== '';
const isJsonObject = (head: string): boolean => head.startsWith('{');
/** The seed switch of InvokeAI's first versions. */
const hasSeedSwitch = (head: string): boolean => /(?:^|[\t-\r ])-S[\t-\r ]*\d/.test(head);

/** The PNG keywords of the tools that write generation parameters, with the test of their text. */
const PNG_KEYWORDS: ReadonlyMap<string, (head: string) => boolean> = new Map([
  // Stable Diffusion web UIs.
  ['parameters', isNotBlank],
  // ComfyUI. A `prompt` that is no JSON object is an ordinary caption.
  ['prompt', isJsonObject],
  ['workflow', isJsonObject],
  // InvokeAI.
  ['invokeai_metadata', isJsonObject],
  ['invokeai_workflow', isJsonObject],
  ['invokeai_graph', isJsonObject],
  ['invokeai', isJsonObject],
  ['sd-metadata', isJsonObject],
  ['Dream', hasSeedSwitch],
  ['dream', hasSeedSwitch],
]);

export function isParametersKeyword(keyword: string): boolean {
  return PNG_KEYWORDS.has(keyword);
}

/** Whether the text under one of the tools' PNG keywords holds generation parameters, by its first bytes. */
export function isParametersHead(keyword: string, head: Uint8Array): boolean {
  return PNG_KEYWORDS.get(keyword)?.(trimAscii(asciiView(head))) ?? false;
}

/**
 * Whether an EXIF `UserComment`, in UTF-8, holds the infotext of the Stable
 * Diffusion web UIs or NovelAI's settings. `cut` says that it is only the start.
 */
export function isUserCommentParameters(text: Uint8Array, cut: boolean): boolean {
  return hasInfotextLine(asciiView(text)) || isNovelAiSettings(text, cut);
}

/** Whether an EXIF value is ComfyUI's `prompt:` or `workflow:` before a JSON object. */
export function isComfyUiValue(value: Uint8Array, cut: boolean): boolean {
  const text = asciiView(value);
  const isPrompt = text.startsWith('prompt:{');
  if (!isPrompt && !text.startsWith('workflow:{')) return false;
  if (cut) return isPrompt && text.includes('"class_type"');
  return parseObject(value.subarray(text.indexOf('{'))) !== null;
}

/** Whether a text is NovelAI's settings: a JSON object with `steps` and `seed`, or with `signed_hash`. */
export function isNovelAiSettings(text: Uint8Array, cut: boolean): boolean {
  let hasKey: (key: string) => boolean;
  if (cut) {
    const start = trimAscii(asciiView(text));
    if (!start.startsWith('{')) return false;
    hasKey = (key) => new RegExp(`"${key}"[\\t-\\r ]*:`).test(start);
  } else {
    const object = parseObject(text);
    if (!object) return false;
    hasKey = (key) => Object.hasOwn(object, key);
  }
  return (hasKey('steps') && hasKey('seed')) || hasKey('signed_hash');
}

/**
 * Whether a line starts with `Steps:` and a number, and has `Seed:` and a
 * number after it. It follows the prompt, so a prompt over the cap hides it.
 */
function hasInfotextLine(text: string): boolean {
  return /(?:^|\n)[ \t]*Steps:[ \t]*\d+,[^\n]*?\bSeed:[ \t]*-?\d/.test(text);
}

/** The bytes as one character each. Only the ASCII ones are sure to be right, and only those are looked for. */
function asciiView(bytes: Uint8Array): string {
  return new TextDecoder('latin1').decode(bytes);
}

/**
 * The JSON object a text holds, or null. As strict as the plugin's parser,
 * which also refuses text that is not UTF-8 and an escaped surrogate with no
 * pair.
 */
function parseObject(bytes: Uint8Array): object | null {
  try {
    const text = trimAscii(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes));
    if (!text.startsWith('{') || isNestedTooDeep(text) || hasLoneSurrogate(text)) return null;
    return JSON.parse(text) as object; // It starts with a brace.
  } catch {
    // The error is dropped, since its message can quote the text.
    return null;
  }
}

/** Checked before parsing, so that the depth a file asks for never reaches the parser's stack. */
function isNestedTooDeep(json: string): boolean {
  let depth = 0;
  let inString = false;
  for (let index = 0; index < json.length; index++) {
    const character = json[index];
    if (character === '"') inString = !inString;
    else if (inString) index += character === '\\' ? 1 : 0;
    else if (character === '{' || character === '[') depth++;
    else if (character === '}' || character === ']') depth--;
    if (depth > MAX_JSON_NESTING) return true;
  }
  return false;
}

/** Whether a `\u` escape is half of a surrogate pair. Every escape is matched, so that `\\ud800` is not taken for one. */
function hasLoneSurrogate(json: string): boolean {
  const escapes = /\\(?:u[dD][89abAB][\da-fA-F]{2}\\u[dD][c-fC-F][\da-fA-F]{2}|(u[dD][89a-fA-F])|[^])/g;
  for (const [, half] of json.matchAll(escapes)) if (half !== undefined) return true;
  return false;
}
