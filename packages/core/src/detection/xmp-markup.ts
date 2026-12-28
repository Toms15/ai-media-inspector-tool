import { isOverUtf8 } from '../domain/text.ts';
import { Damage } from './damage.ts';

/** Most attributes on one element, namespace declarations included. */
const MAX_ATTRIBUTES = 1024;

/** Most namespace declarations in the whole packet, used or not. */
const MAX_DECLARATIONS = 1024;

/** Most `>` characters, as written, in all the quoted values of one element. A value's length has no cap of its own. */
const MAX_QUOTED_GT = 1024;

/** Most processing instructions whose name starts with `xml`, in any case, the XML declaration included. */
const MAX_RESERVED_INSTRUCTIONS = 1024;

/** Longest comment, CDATA section or processing instruction, in UTF-8 bytes between its delimiters. */
const MAX_MARKUP_LENGTH = 256 * 1024;

/** A reference to one of XML's own entities or to a character by its number: at most 6 hexadecimal or 7 decimal digits after the zeros. */
const REFERENCE = /&(?:amp|lt|gt|quot|apos|#x0*([0-9a-fA-F]{1,6})|#0*([0-9]{1,7}));/y;

/**
 * Checks, in one pass before the parser starts, the plugin's caps on the markup
 * of an XMP packet (plugin ADR 0008), and that the name of each processing
 * instruction ends as XML asks, which the parser does not check. Throws Damage,
 * but never for well-formed XML within the caps. The pass also refuses what the
 * plugin refuses in its own, so that of two faults both report the same one:
 * `--` in a comment, a colon in the name of an instruction, what does not end,
 * and a bad reference before what is over a cap. Any other fault is left to the
 * parser.
 *
 * In `xml` each character stands for one byte when `isBytes`, for a packet that
 * is not UTF-8.
 *
 * Every search either ends where the next one starts or is the last, so the time
 * is linear in the length of the packet.
 */
export function checkMarkup(xml: string, isBytes = false): void {
  try {
    readMarkup(xml, 0, isBytes, false);
  } catch (error) {
    // Only now, as a packet can hold a million references and the parser checks them all.
    if (error instanceof Damage && error.reason === 'over_limit') readMarkup(xml, 0, isBytes, true);
    throw error;
  }
}

/** Refuses a bad reference after the markup that ends at `from`, in a packet that `checkMarkup` has passed. */
export function checkReferencesAfter(xml: string, from: number): void {
  if (xml.includes('&', from)) readMarkup(xml, from, false, true);
}

function readMarkup(xml: string, from: number, isBytes: boolean, withReferences: boolean): void {
  let declarations = 0;
  let reserved = 0;
  let isNameBad = false;

  let end = from;
  while (true) {
    const at = xml.indexOf('<', end);
    if (withReferences) checkReferences(xml, end, at === -1 ? xml.length : at);
    if (at === -1) break;

    if (xml.startsWith('<?', at)) {
      if (/^xml/i.test(xml.slice(at + 2, at + 5)) && ++reserved > MAX_RESERVED_INSTRUCTIONS) {
        throw new Damage('over_limit');
      }
      const nameEnd = search(/[:? \t\r\n]/g, xml, at + 2);
      if (xml.charAt(nameEnd) === ':') throw new Damage('damaged_xmp');
      // Left for the end, as the plugin finds it only after this pass.
      isNameBad ||= xml.charAt(nameEnd) === '?' && xml.charAt(nameEnd + 1) !== '>';
      end = skipTo('?>', xml, at + 2, isBytes);
    } else if (xml.startsWith('<!--', at)) {
      // A comment ends at its first `--`, or is damaged.
      end = skipTo('--', xml, at + 4, isBytes) + 1;
      if (xml.charAt(end - 1) !== '>') throw new Damage('damaged_xmp');
    } else if (xml.startsWith('<![CDATA[', at)) {
      end = skipTo(']]>', xml, at + 9, isBytes);
    } else if (xml.startsWith('<!', at)) {
      throw new Damage('damaged_xmp');
    } else {
      ({ end, declarations } = readTag(xml, at + 1, declarations, withReferences));
    }
  }
  if (isNameBad) throw new Damage('damaged_xmp');
}

/** Refuses an `&` between two offsets that opens no reference XML allows without a DTD. */
function checkReferences(xml: string, from: number, end: number): void {
  if (from === end) return;
  const text = xml.slice(from, end);
  for (let at = text.indexOf('&'); at !== -1; at = text.indexOf('&', REFERENCE.lastIndex)) {
    REFERENCE.lastIndex = at;
    const reference = REFERENCE.exec(text);
    if (!reference) throw new Damage('damaged_xmp');
    const [, hexadecimal, decimal] = reference;
    const code = hexadecimal === undefined ? decimal && parseInt(decimal, 10) : parseInt(hexadecimal, 16);
    if (typeof code === 'number' && !isXmlCharacter(code)) throw new Damage('damaged_xmp');
  }
}

/** Whether XML 1.0 allows a character (production 2). */
function isXmlCharacter(code: number): boolean {
  if (code < 0x20) return code === 0x9 || code === 0xa || code === 0xd;
  return code <= 0xd7ff || (code >= 0xe000 && code <= 0xfffd) || (code >= 0x10000 && code <= 0x10ffff);
}

/** The offset after `close`, which ends the markup whose content starts at `from`. */
function skipTo(close: string, xml: string, from: number, isBytes: boolean): number {
  const end = xml.indexOf(close, from);
  if (end === -1) throw new Damage('damaged_xmp');
  const isOver = isBytes ? end - from > MAX_MARKUP_LENGTH : isOverUtf8(xml.slice(from, end), MAX_MARKUP_LENGTH);
  if (isOver) throw new Damage('over_limit');
  return end + close.length;
}

/**
 * Goes through the start or end tag whose name is at `from`. Each quoted value
 * is an attribute, whose name is what follows the element's name or the value
 * before. `declarations` are the namespace declarations of the packet so far.
 */
function readTag(
  xml: string,
  from: number,
  declarations: number,
  withReferences: boolean,
): { readonly end: number; readonly declarations: number } {
  let attributes = 0;
  let quotedGt = 0;
  let at = search(/[ \t\r\n"'>]/g, xml, from);

  while (true) {
    const name = search(/[^ \t\r\n]/g, xml, at);
    const open = search(/["'>]/g, xml, name);
    const quote = xml.charAt(open);
    if (quote === '>') return { end: open + 1, declarations };

    const close = quote === '' ? -1 : xml.indexOf(quote, open + 1);
    if (close === -1) throw new Damage('damaged_xmp');
    if (withReferences) checkReferences(xml, open + 1, close);

    // `xmlns` or `xmlns:prefix`, but not a longer name such as `xmlnsq`.
    if (/^xmlns[:= \t\r\n]/.test(xml.slice(name, name + 6))) declarations++;
    quotedGt += countGt(xml.slice(open + 1, close));
    if (++attributes > MAX_ATTRIBUTES || quotedGt > MAX_QUOTED_GT || declarations > MAX_DECLARATIONS) {
      throw new Damage('over_limit');
    }
    at = close + 1;
  }
}

function countGt(value: string): number {
  let count = 0;
  for (let at = value.indexOf('>'); at !== -1; at = value.indexOf('>', at + 1)) count++;
  return count;
}

/** The offset of the first match of a global `pattern` at or after `from`, or the end of the text. */
function search(pattern: RegExp, text: string, from: number): number {
  pattern.lastIndex = from;
  return pattern.exec(text)?.index ?? text.length;
}
