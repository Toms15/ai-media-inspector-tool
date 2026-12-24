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

/**
 * Checks, in one pass before the parser starts, the plugin's caps on the markup
 * of an XMP packet (plugin ADR 0008), and that the name of each processing
 * instruction ends as XML asks, which the parser does not check. Throws Damage,
 * but never for well-formed XML within the caps. Any other fault is left to the
 * parser: what is seen after one does not matter, as the packet is damage anyway.
 *
 * Every search either ends where the next one starts or is the last, so the time
 * is linear in the length of the packet.
 */
export function checkMarkup(xml: string): void {
  let declarations = 0;
  let reserved = 0;

  let at = xml.indexOf('<');
  while (at !== -1) {
    let end: number;
    if (xml.startsWith('<?', at)) {
      if (/^xml/i.test(xml.slice(at + 2, at + 5)) && ++reserved > MAX_RESERVED_INSTRUCTIONS) {
        throw new Damage('over_limit');
      }
      checkInstructionName(xml, at + 2);
      end = skipTo('?>', xml, at + 2);
    } else if (xml.startsWith('<!--', at)) {
      end = skipTo('-->', xml, at + 4);
    } else if (xml.startsWith('<![CDATA[', at)) {
      end = skipTo(']]>', xml, at + 9);
    } else {
      const tag = readTag(xml, at + 1);
      declarations += tag.declarations;
      if (declarations > MAX_DECLARATIONS) throw new Damage('over_limit');
      end = tag.end;
    }
    at = xml.indexOf('<', end);
  }
}

/** Refuses a processing instruction whose name, at `from`, is followed by a `?` that does not close it. */
function checkInstructionName(xml: string, from: number): void {
  const end = search(/[? \t\r\n]/g, xml, from);
  if (xml.charAt(end) === '?' && xml.charAt(end + 1) !== '>') throw new Damage('damaged_xmp');
}

/** The offset after `close`, which ends the markup whose content starts at `from`. */
function skipTo(close: string, xml: string, from: number): number {
  const end = xml.indexOf(close, from);
  if (end === -1) throw new Damage('damaged_xmp');
  // A UTF-16 unit takes at most 3 bytes, so short content needs no count.
  if ((end - from) * 3 > MAX_MARKUP_LENGTH && new TextEncoder().encode(xml.slice(from, end)).length > MAX_MARKUP_LENGTH) {
    throw new Damage('over_limit');
  }
  return end + close.length;
}

/**
 * Goes through the start or end tag whose name is at `from`. Each quoted value
 * is an attribute, whose name is what follows the element's name or the value
 * before.
 */
function readTag(xml: string, from: number): { readonly end: number; readonly declarations: number } {
  let attributes = 0;
  let declarations = 0;
  let quotedGt = 0;
  let at = search(/[ \t\r\n"'>]/g, xml, from);

  while (true) {
    const name = search(/[^ \t\r\n]/g, xml, at);
    const open = search(/["'>]/g, xml, name);
    const quote = xml.charAt(open);
    if (quote === '>') return { end: open + 1, declarations };

    const close = quote === '' ? -1 : xml.indexOf(quote, open + 1);
    if (close === -1) throw new Damage('damaged_xmp');

    // `xmlns` or `xmlns:prefix`, but not a longer name such as `xmlnsq`.
    if (/^xmlns[:= \t\r\n]/.test(xml.slice(name, name + 6))) declarations++;
    quotedGt += countGt(xml.slice(open + 1, close));
    if (++attributes > MAX_ATTRIBUTES || quotedGt > MAX_QUOTED_GT) throw new Damage('over_limit');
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
