import { SaxesParser } from 'saxes';
import { cutUtf8, trimAscii } from '../domain/text.ts';
import type { AigcLabel } from '../domain/vocabulary.ts';
import { MAX_LABELS, readXmpLabel } from './aigc-label.ts';
import { Damage } from './damage.ts';
import { MAX_FIELD_LENGTH } from './generation-parameters.ts';
import { checkNameLength, XmlNamespaces, type Element, type ExpandedName } from './xml-namespaces.ts';
import { checkMarkup, checkReferencesAfter } from './xmp-markup.ts';

/** Largest XMP packet parsed, in bytes, Extended XMP included. */
export const MAX_XMP_LENGTH = 4 * 1024 * 1024;

/**
 * Most elements open at once: the limit of libxml, which the plugin's detector
 * uses.
 */
const MAX_DEPTH = 256;

/**
 * libxml reads a packet 4 bytes first and then this many at a time, and reports
 * a fault as soon as it has read it.
 */
const READ_LENGTH = 512;

/** Most values kept per property. */
const MAX_VALUES = 32;

/** Longest value kept, in UTF-8 bytes. */
const MAX_VALUE_LENGTH = 4096;

export const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';

/** The XMP values the detector uses: raw, untrusted text, except the AI fields and labels. */
export interface XmpFacts {
  readonly digitalSourceTypes: string[];
  readonly software: string[];
  readonly createDates: string[];
  /** The GUID of the Extended XMP that goes with the packet. */
  readonly extendedGuids: string[];
  /** Candidates for a Remote manifest reference, in document order. */
  readonly provenance: string[];
  /** Names of the IPTC AI fields that are filled in, each once. */
  readonly iptcAiFields: string[];
  /** The AI systems named as used, only to look for listed names in them. */
  readonly aiSystems: string[];
  /** What the AIGC labels say, whose text is not kept. */
  readonly aigcLabels: AigcLabel[];
  /** Free text a person may have typed, by the name of its field, in the order the fields are searched. */
  readonly freeTexts: Readonly<Record<FreeTextField, string[]>>;
}

interface Property {
  readonly key: Exclude<keyof XmpFacts, 'freeTexts'>;
  /** What is kept in place of the text, for a property whose text must not be. */
  readonly label?: string;
  /** Most characters of its element text collected, when they are not MAX_VALUE_LENGTH. */
  readonly maxText?: number;
}

interface FreeTextProperty {
  readonly key: 'freeTexts';
  readonly field: FreeTextField;
  readonly label?: undefined;
  readonly maxText: number;
}

export const IPTC_EXTENSION = 'http://iptc.org/std/Iptc4xmpExt/2008-02-29/';
/** Namespace of the note that names an Extended XMP. */
export const XMP_NOTE = 'http://ns.adobe.com/xmp/note/';
const XMP = 'http://ns.adobe.com/xap/1.0/';

const DUBLIN_CORE = 'http://purl.org/dc/elements/1.1/';
const PHOTOSHOP = 'http://ns.adobe.com/photoshop/1.0/';
const TIFF = 'http://ns.adobe.com/tiff/1.0/';

/** The free-text properties, as namespace URI and local name, which is the name of the field too. */
const FREE_TEXTS = [
  [DUBLIN_CORE, 'description'],
  [DUBLIN_CORE, 'title'],
  [PHOTOSHOP, 'Headline'],
  [PHOTOSHOP, 'Credit'],
  [PHOTOSHOP, 'Instructions'],
  [TIFF, 'ImageDescription'],
  ['http://ns.adobe.com/exif/1.0/', 'UserComment'],
] as const;

type FreeTextField = (typeof FREE_TEXTS)[number][1];
type AnyProperty = Property | FreeTextProperty;

const isFilledIn = (label: string): Property => ({ key: 'iptcAiFields', label });

/** What is read from each property, as "namespace URI local name". */
const PROPERTIES: ReadonlyMap<string, readonly AnyProperty[]> = new Map<string, readonly AnyProperty[]>([
  [`${IPTC_EXTENSION} DigitalSourceType`, [{ key: 'digitalSourceTypes' }]],
  [`${XMP} CreatorTool`, [{ key: 'software' }]],
  [`${TIFF} Software`, [{ key: 'software' }]],
  [`${XMP} CreateDate`, [{ key: 'createDates' }]],
  [`${XMP_NOTE} HasExtendedXMP`, [{ key: 'extendedGuids' }]],
  ['http://purl.org/dc/terms/ provenance', [{ key: 'provenance' }]],
  // The AIGC label. One character over its cap tells a cut text from a whole one.
  ['http://www.tc260.org.cn/ns/AIGC/1.0/ AIGC', [{ key: 'aigcLabels', maxText: MAX_FIELD_LENGTH + 1 }]],
  // The IPTC 2025.1 AI fields: one holds the prompt, another a person's name.
  [`${IPTC_EXTENSION} AISystemUsed`, [isFilledIn('AISystemUsed'), { key: 'aiSystems' }]],
  ...['AIPromptInformation', 'AISystemVersionUsed', 'AIPromptWriterName'].map(
    (label): [string, readonly AnyProperty[]] => [`${IPTC_EXTENSION} ${label}`, [isFilledIn(label)]],
  ),
  ...FREE_TEXTS.map(
    ([uri, field]): [string, readonly AnyProperty[]] => [`${uri} ${field}`, [{ key: 'freeTexts', field, maxText: MAX_FIELD_LENGTH }]],
  ),
]);

/** The namespaces of PROPERTIES. */
const PROPERTY_NAMESPACES: ReadonlySet<string> = new Set(
  Array.from(PROPERTIES.keys(), (name) => name.slice(0, name.indexOf(' '))),
);

/** What is being read from the property element that is open. */
interface OpenProperty {
  readonly property: AnyProperty;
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
 * A packet that is not UTF-8, declares a DTD, is not well-formed, or is over a
 * cap on its size, markup or names is Damage, and gives no value at all. The
 * parser knows only XML's five own entities and character references; any
 * other entity is an error.
 */
export function parseXmp(packet: Uint8Array): XmpFacts {
  if (packet.length > MAX_XMP_LENGTH) throw new Damage('over_limit');

  const xml = decodePacket(packet);
  checkText(xml);

  const facts: XmpFacts = {
    digitalSourceTypes: [],
    software: [],
    createDates: [],
    extendedGuids: [],
    provenance: [],
    iptcAiFields: [],
    aiSystems: [],
    aigcLabels: [],
    freeTexts: { description: [], title: [], Headline: [], Credit: [], Instructions: [], ImageDescription: [], UserComment: [] },
  };
  const parser = new SaxesParser({ xmlns: false, position: false });
  const namespaces = new XmlNamespaces();
  let depth = 0;
  let open: OpenProperty[] = [];
  /** The depth of the property element that is open. */
  let openDepth = 0;
  /**
   * The first tag that declares a namespace URI over its cap: where it ends, and
   * up to where the plugin reports a fault instead.
   */
  let longUri: { readonly tagEnd: number; readonly faultsEnd: number } | null = null;

  /** Refuses the packet for a long URI, once `at` is past the faults the plugin reports instead. */
  const checkLongUri = (at: number): void => {
    if (longUri === null || at <= longUri.faultsEnd) return;
    // The plugin has looked for these in the whole packet before it reads any URI.
    checkReferencesAfter(xml, longUri.tagEnd);
    throw new Damage('over_limit');
  };

  parser.on('error', () => {
    checkLongUri(parser.position);
    throw new Damage('damaged_xmp');
  });
  parser.on('doctype', () => {
    throw new Damage('damaged_xmp');
  });

  parser.on('processinginstruction', ({ target }) => {
    checkLongUri(parser.position);
    // Namespaces in XML allows no colon in this name.
    if (target.includes(':')) throw new Damage('damaged_xmp');
    checkNameLength(target);
  });

  parser.on('opentag', ({ name, attributes: written }) => {
    checkLongUri(parser.position);
    depth++;
    if (depth > MAX_DEPTH || (parser.xmlDecl.version ?? '1.0') !== '1.0') throw new Damage('damaged_xmp');

    const tag = namespaces.open(name, written);
    if (namespaces.hasLongUri) longUri ??= { tagEnd: parser.position, faultsEnd: endOfRead(xml, parser.position) };

    if (open.length > 0) {
      if (tag.uri === RDF && tag.local === 'li') {
        for (const value of open) {
          if (value.item !== null) keep(facts, value.property, value.item);
          value.item = '';
        }
      }
      return;
    }

    for (const attribute of tag.attributes) {
      for (const property of propertiesNamed(attribute)) keep(facts, property, attribute.value);
    }

    const properties = propertiesNamed(tag);
    if (properties.length === 0) return;
    const resource = rdfResource(tag);
    if (resource === null) {
      open = properties.map((property) => ({ property, text: '', item: null }));
      openDepth = depth;
    } else for (const property of properties) keep(facts, property, resource);
  });

  const addText = (written: string): void => {
    for (const value of open) {
      const { label, maxText = MAX_VALUE_LENGTH } = value.property;
      const text = label === undefined ? written : filledIn(written.slice(0, MAX_VALUE_LENGTH));
      if (value.item === null) value.text = append(value.text, text, maxText);
      else value.item = append(value.item, text, maxText);
    }
  };
  parser.on('text', (text) => {
    // White space alone between two nodes is layout, as for the plugin's parser.
    if (trimAscii(text) !== '') addText(text);
  });
  parser.on('cdata', addText);

  parser.on('closetag', () => {
    if (openDepth === depth) {
      for (const { property, item, text } of open) keep(facts, property, item ?? text);
      open = [];
      openDepth = 0;
    }
    namespaces.close();
    depth--;
  });

  parser.write(xml);
  // What is missing at the end, the plugin finds last.
  checkLongUri(Infinity);
  parser.close();
  return facts;
}

/** Where the plugin's parser has read up to when it meets the end of a tag, at `offset`. */
function endOfRead(xml: string, offset: number): number {
  const bytes = new TextEncoder().encode(xml.slice(0, offset)).length;
  const more = (READ_LENGTH - ((bytes - 4) % READ_LENGTH)) % READ_LENGTH;
  return offset + cutUtf8(xml.slice(offset, offset + more), more).length;
}

/**
 * The packet as text, without the NULs and white space that may pad it. One that
 * is not UTF-8 is Damage: over a cap when its markup is, as for the plugin.
 */
export function decodePacket(packet: Uint8Array): string {
  let text: string;
  try {
    // The parser drops one byte order mark. Dropping one here too would let a second one through.
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(packet);
  } catch {
    // One character for each byte. The caps are not for UTF-16, told by its byte order mark or by a NUL.
    const bytes = trimPadding(new TextDecoder('latin1').decode(packet));
    if (!/^(?:\xfe\xff|\xff\xfe)/.test(bytes)) checkText(bytes, true);
    throw new Damage('damaged_xmp');
  }
  return trimPadding(text);
}

/** Refuses a DTD, and markup that is damaged or over a cap. */
function checkText(xml: string, isBytes = false): void {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Damage('damaged_xmp');
  checkMarkup(xml, isBytes);
}

function trimPadding(text: string): string {
  let end = text.length;
  while (end > 0 && '\0 \t\r\n'.includes(text.charAt(end - 1))) end--;
  // A NUL still there means UTF-16 or UTF-32 without a byte order mark.
  if (text.lastIndexOf('\0', end - 1) !== -1) throw new Damage('damaged_xmp');
  return text.slice(0, end);
}

/** What is read under that name, if anything. The namespace goes first, so that a long URI is not copied for every name. */
function propertiesNamed({ uri, local }: ExpandedName): readonly AnyProperty[] {
  return (PROPERTY_NAMESPACES.has(uri) && PROPERTIES.get(`${uri} ${local}`)) || [];
}

function rdfResource(tag: Element): string | null {
  const attribute = tag.attributes.find(({ uri, local }) => uri === RDF && local === 'resource');
  return attribute?.value ?? null;
}

/** Adds text until there are `max` characters of it, enough to fill a value. */
function append(text: string, more: string, max: number): string {
  return text.length < max ? text + more : text;
}

/** Stands for a text that must not be kept: a mark when it is not blank. */
function filledIn(text: string): string {
  return trimAscii(text) === '' ? '' : '+';
}

/**
 * Keeps a value that is not blank, trimmed and cut, or what stands in its place:
 * the property's label, once, or what an AIGC label says.
 */
function keep(facts: XmpFacts, property: AnyProperty, raw: string): void {
  const { key, label, maxText = MAX_VALUE_LENGTH } = property;
  if (key === 'aigcLabels') {
    const says = facts.aigcLabels.length < MAX_LABELS ? readXmpLabel(raw) : null;
    if (says) facts.aigcLabels.push(says);
    return;
  }
  const values = property.key === 'freeTexts' ? facts.freeTexts[property.field] : facts[property.key];
  if (label !== undefined) {
    if (filledIn(raw) !== '' && !values.includes(label)) values.push(label);
    return;
  }
  const value = trimAscii(cutUtf8(raw, maxText));
  if (value !== '' && values.length < MAX_VALUES) values.push(value);
}
