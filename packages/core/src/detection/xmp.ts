import { SaxesParser, type SaxesTagNS } from 'saxes';
import { cutUtf8, trimAscii } from '../domain/text.ts';
import { Damage } from './damage.ts';

/** Largest XMP packet parsed, in bytes. */
const MAX_XMP_LENGTH = 4 * 1024 * 1024;

/**
 * Most elements open at once: the limit of libxml, which the plugin's detector
 * uses. It also bounds the parser's search for a namespace prefix, which goes
 * through every open element.
 */
const MAX_DEPTH = 256;

/** Most values kept per property. */
const MAX_VALUES = 32;

/** Longest value kept, in UTF-8 bytes. */
const MAX_VALUE_LENGTH = 4096;

/**
 * How the part of a name after its prefix must start: NameStartChar of XML 1.0
 * (fifth edition, production 4) without the colon, as Namespaces in XML asks.
 * The parser checks every other character of a name, but not this one.
 */
const LOCAL_NAME_START =
  /^[A-Z_a-z\u{C0}-\u{D6}\u{D8}-\u{F6}\u{F8}-\u{2FF}\u{370}-\u{37D}\u{37F}-\u{1FFF}\u{200C}\u{200D}\u{2070}-\u{218F}\u{2C00}-\u{2FEF}\u{3001}-\u{D7FF}\u{F900}-\u{FDCF}\u{FDF0}-\u{FFFD}\u{10000}-\u{EFFFF}]/u;

const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';

/** The XMP values the detector uses: raw, untrusted text. */
export interface XmpFacts {
  readonly digitalSourceTypes: string[];
  readonly software: string[];
  readonly createDates: string[];
}

/** The properties read, as "namespace URI local name". */
const PROPERTIES: ReadonlyMap<string, keyof XmpFacts> = new Map([
  ['http://iptc.org/std/Iptc4xmpExt/2008-02-29/ DigitalSourceType', 'digitalSourceTypes'],
  ['http://ns.adobe.com/xap/1.0/ CreatorTool', 'software'],
  ['http://ns.adobe.com/tiff/1.0/ Software', 'software'],
  ['http://ns.adobe.com/xap/1.0/ CreateDate', 'createDates'],
]);

/** The property element being read. */
interface OpenProperty {
  readonly name: keyof XmpFacts;
  readonly depth: number;
  /** Its own text, which counts only when it has no items. */
  text: string;
  /** The text of the current rdf:li, once there is one. */
  item: string | null;
}

/**
 * Reads the properties the detector uses from one XMP packet. A property is
 * found by namespace URI and local name, never by prefix, wherever it is
 * written as an attribute, element text, rdf:resource or the rdf:li items of
 * an array.
 *
 * A packet that is not UTF-8, declares a DTD, or is not well-formed is Damage,
 * and gives no value at all. The parser knows only XML's five own entities and
 * character references; any other entity is an error.
 */
export function parseXmp(packet: Uint8Array): XmpFacts {
  if (packet.length > MAX_XMP_LENGTH) throw new Damage('over_limit');

  const xml = decode(packet);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Damage('damaged_xmp');

  const facts: XmpFacts = { digitalSourceTypes: [], software: [], createDates: [] };
  const parser = new SaxesParser({ xmlns: true, position: false });
  let depth = 0;
  let property: OpenProperty | null = null;

  parser.on('error', () => {
    throw new Damage('damaged_xmp');
  });
  parser.on('doctype', () => {
    throw new Damage('damaged_xmp');
  });

  parser.on('opentag', (tag) => {
    depth++;
    if (depth > MAX_DEPTH || (parser.xmlDecl.version ?? '1.0') !== '1.0') throw new Damage('damaged_xmp');

    const attributes = Object.values(tag.attributes);
    if (![tag, ...attributes].every(({ local }) => LOCAL_NAME_START.test(local))) throw new Damage('damaged_xmp');

    if (property) {
      if (tag.uri === RDF && tag.local === 'li') {
        if (property.item !== null) keep(facts, property.name, property.item);
        property.item = '';
      }
      return;
    }

    for (const { uri, local, value } of attributes) {
      const name = PROPERTIES.get(`${uri} ${local}`);
      if (name) keep(facts, name, value);
    }

    const name = PROPERTIES.get(`${tag.uri} ${tag.local}`);
    if (!name) return;
    const resource = rdfResource(tag);
    if (resource === null) property = { name, depth, text: '', item: null };
    else keep(facts, name, resource);
  });

  const addText = (text: string): void => {
    if (!property) return;
    if (property.item === null) property.text = append(property.text, text);
    else property.item = append(property.item, text);
  };
  parser.on('text', (text) => {
    // White space alone between two nodes is layout, as for the plugin's parser.
    if (trimAscii(text) !== '') addText(text);
  });
  parser.on('cdata', addText);

  parser.on('closetag', () => {
    if (property?.depth === depth) {
      keep(facts, property.name, property.item ?? property.text);
      property = null;
    }
    depth--;
  });

  parser.write(xml).close();
  return facts;
}

/** The packet as text, without the NULs and white space that may pad it. */
function decode(packet: Uint8Array): string {
  let text: string;
  try {
    // The parser drops one byte order mark. Dropping one here too would let a second one through.
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(packet);
  } catch {
    throw new Damage('damaged_xmp');
  }

  let end = text.length;
  while (end > 0 && '\0 \t\r\n'.includes(text.charAt(end - 1))) end--;
  // A NUL still there means UTF-16 or UTF-32 without a byte order mark.
  if (text.lastIndexOf('\0', end - 1) !== -1) throw new Damage('damaged_xmp');
  return text.slice(0, end);
}

function rdfResource(tag: SaxesTagNS): string | null {
  const attribute = Object.values(tag.attributes).find(({ uri, local }) => uri === RDF && local === 'resource');
  return attribute?.value ?? null;
}

/** Adds text until there is enough of it to fill a value. */
function append(text: string, more: string): string {
  return text.length < MAX_VALUE_LENGTH ? text + more : text;
}

/** Keeps a value that is not blank, trimmed and cut. */
function keep(facts: XmpFacts, name: keyof XmpFacts, raw: string): void {
  const value = trimAscii(cutUtf8(raw, MAX_VALUE_LENGTH));
  if (value !== '' && facts[name].length < MAX_VALUES) facts[name].push(value);
}
