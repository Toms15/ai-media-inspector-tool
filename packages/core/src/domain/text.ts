/** Whether a UTF-16 code unit is one of the characters PHP's `trim()` removes. */
function isBlank(code: number): boolean {
  return code === 0x20 || (code >= 0x09 && code <= 0x0b) || code === 0x0d || code === 0x00;
}

/**
 * `text` without the ASCII white space and NULs around it, as the plugin trims
 * it: `String.prototype.trim` would also remove Unicode spaces.
 */
export function trimAscii(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && isBlank(text.charCodeAt(start))) start++;
  while (end > start && isBlank(text.charCodeAt(end - 1))) end--;
  return text.slice(start, end);
}

/** Whether `text` takes more than `maxBytes` in UTF-8. */
export function isOverUtf8(text: string, maxBytes: number): boolean {
  // A UTF-16 unit takes 1 to 3 bytes, so most texts need no encoding.
  if (text.length > maxBytes) return true;
  return text.length * 3 > maxBytes && new TextEncoder().encode(text).length > maxBytes;
}

/** The start of `text`, at most `maxBytes` long in UTF-8 and never cut inside a character. */
export function cutUtf8(text: string, maxBytes: number): string {
  let bytes = 0;
  let end = 0;
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (bytes > maxBytes) break;
    end += character.length;
  }
  return text.slice(0, end);
}

/** The text of UTF-8 bytes, with a `?` for each byte that is not part of a valid character, as in the plugin. */
export function decodeUtf8(bytes: Uint8Array): string {
  const valid = bytes.slice();
  for (let index = 0; index < valid.length; ) {
    const length = characterLength(bytes, index);
    if (length === 0) valid[index] = 0x3f;
    index += length || 1;
  }
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(valid);
}

/** The length of the UTF-8 character at `index` (RFC 3629), or 0 when none is there. */
function characterLength(bytes: Uint8Array, index: number): number {
  // Run for every byte of a text, so nothing is allocated here.
  const first = bytes[index] ?? 0;
  if (first < 0x80) return 1;

  const second = bytes[index + 1] ?? 0;
  const third = bytes[index + 2] ?? 0;
  const fourth = bytes[index + 3] ?? 0;
  if (first >= 0xc2 && first <= 0xdf) return continues(second) ? 2 : 0;
  if (first >= 0xe0 && first <= 0xef) {
    const isInRange = second >= (first === 0xe0 ? 0xa0 : 0x80) && second <= (first === 0xed ? 0x9f : 0xbf);
    return isInRange && continues(third) ? 3 : 0;
  }
  if (first >= 0xf0 && first <= 0xf4) {
    const isInRange = second >= (first === 0xf0 ? 0x90 : 0x80) && second <= (first === 0xf4 ? 0x8f : 0xbf);
    return isInRange && continues(third) && continues(fourth) ? 4 : 0;
  }
  return 0;
}

function continues(byte: number): boolean {
  return byte >= 0x80 && byte <= 0xbf;
}
