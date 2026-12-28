import { SaxesParser } from 'saxes';
import { Damage } from '../detection/damage.ts';
import { decodeField } from '../detection/known-generators.ts';
import { XML, XmlNamespaces, type Element, type ExpandedName } from '../detection/xml-namespaces.ts';
import { decodePacket, IPTC_EXTENSION, parseXmp, RDF, XMP_NOTE } from '../detection/xmp.ts';
import { aiSourceType, type AiSourceType } from '../domain/digital-source-type.ts';
import { isRemoteManifestUri } from '../domain/remote-manifest.ts';
import { trimAscii } from '../domain/text.ts';
import { nextTask } from '../next-task.ts';
import type { Declaration } from './mark.ts';
import { Refusal } from './refusal.ts';

/** Largest packet read or written, in bytes: the plugin's limit. */
export const MAX_PACKET_LENGTH = 1024 * 1024;

/**
 * Most characters kept of a value in the file. No value written is as long, so a
 * cut one always differs. Elements can be nested, each with a copy of the text
 * inside it, so whole values could take hundreds of MiB.
 */
const MAX_VALUE_LENGTH = 255;

/**
 * Most characters of a packet read without a pause. Reading one of 1 MB made to
 * be slow can take ten times as long as the detector does, and the page looks at
 * an image before a person asks to mark it. Ordinary packets are shorter.
 */
const STRETCH_LENGTH = 64 * 1024;

/** The properties written, in the IPTC Extension namespace. */
export type Property = 'DigitalSourceType' | 'AISystemUsed';

/** The values that are not blank of each property, trimmed. A cut one ends with an ellipsis. */
export type Values = Readonly<Record<Property, readonly string[]>>;

export const NO_VALUES: Values = { DigitalSourceType: [], AISystemUsed: [] };

const SOURCE_TYPES: Readonly<Record<Declaration['origin'], AiSourceType>> = {
  generated: 'trainedAlgorithmicMedia',
  edited: 'compositeWithTrainedAlgorithmicMedia',
};

const SOURCE_TYPE_URI = 'http://cv.iptc.org/newscodes/digitalsourcetype/';

/** The prefix IPTC gives to its Extension. */
const IPTC_PREFIX = 'Iptc4xmpExt';

/** New text in place of a range of the packet, which may be empty. */
interface Edit {
  readonly from: number;
  readonly to: number;
  readonly text: string;
}

/** Makes the edit that puts text at one place of the packet. */
type EditMaker = (text: string) => Edit;

/** What one XMP packet says of the two properties, and where to add them. */
interface PacketFacts {
  /** Those of the image and of anything else the packet describes. */
  readonly values: Values;
  /** Where the image has a property that is blank, to fill it in. Null for one that is there more than once, or whose form leaves no place for text. */
  readonly blanks: ReadonlyMap<Property, EditMaker | null>;
  /** The encoding its XML declaration names, in lower case. The packet itself has been read as UTF-8. */
  readonly encoding: string | null;
  /** Where the image's description takes new properties, given as attributes. Null when there is no `rdf:RDF`. */
  readonly description: { readonly prefix: string; readonly add: EditMaker } | null;
}

/**
 * Reads a packet, and gives what writes it: the packet with what is declared
 * added, and every other character as it was; a new one in place of a blank
 * packet. Null when the file already says it all, in the packet or `elsewhere`.
 * A value that differs is a Refusal, and a packet that cannot be read is Damage.
 */
export async function packetWriter(
  packet: Uint8Array,
  elsewhere = NO_VALUES,
): Promise<(declaration: Declaration) => Uint8Array | null> {
  const facts = await readPacket(packet);
  return (declaration) => markPacket(packet, facts, declaration, elsewhere);
}

function markPacket(packet: Uint8Array, facts: PacketFacts | null, declaration: Declaration, elsewhere: Values): Uint8Array | null {
  const missing = missingValues(joinValues([facts?.values ?? NO_VALUES, elsewhere]), declaration);
  if (missing.size === 0) return null;
  if (!facts) return new TextEncoder().encode(newPacket(missing));

  const { blanks, encoding, description } = facts;
  if (encoding !== null && encoding !== 'utf-8' && encoding !== 'utf8') throw new Refusal('other_encoding');

  const edits: Edit[] = [];
  for (const [property, value] of missing) {
    const fill = blanks.get(property);
    if (fill === undefined) continue;
    if (fill === null) throw new Refusal('unfillable');
    edits.push(fill(escapeXml(value)));
    missing.delete(property);
  }
  if (missing.size > 0) {
    if (!description) throw new Damage('damaged_xmp');
    edits.push(description.add(attributesOf(missing, description.prefix)));
  }

  // From the last one, so that each leaves the places of the others as they are.
  edits.sort((a, b) => b.from - a.from);
  const text = edits.reduce(
    (xml, edit) => xml.slice(0, edit.from) + edit.text + xml.slice(edit.to),
    new TextDecoder('utf-8', { ignoreBOM: true }).decode(packet),
  );
  const marked = new TextEncoder().encode(text);
  if (marked.length > MAX_PACKET_LENGTH) throw new Refusal('too_large');
  return marked;
}

/** What a packet that is only read says, by the same rules as one that is written. */
export async function packetValues(packet: Uint8Array): Promise<Values> {
  return (await readPacket(packet))?.values ?? NO_VALUES;
}

/** The value of a property outside XMP, read as the detector does and cut as in a packet. Empty when blank. */
export function plainValue(text: Uint8Array): string {
  return cutValue(decodeField(text).value);
}

/** All the values, in the order given. */
export function joinValues(all: readonly Values[]): Values {
  return {
    DigitalSourceType: all.flatMap((values) => values.DigitalSourceType),
    AISystemUsed: all.flatMap((values) => values.AISystemUsed),
  };
}

/** The declared values that are not among those of the file. One that differs is a Refusal: nothing is ever replaced. */
function missingValues(values: Values, { origin, aiSystem }: Declaration): Map<Property, string> {
  const code = SOURCE_TYPES[origin];
  const otherType = values.DigitalSourceType.find((value) => aiSourceType(value) !== code);
  if (otherType !== undefined) throw new Refusal('different_source_type', otherType);
  // A name already there is no conflict when none is declared.
  const otherSystem = values.AISystemUsed.find((value) => aiSystem !== null && value !== aiSystem);
  if (otherSystem !== undefined) throw new Refusal('different_ai_system', otherSystem);

  const missing = new Map<Property, string>();
  if (values.DigitalSourceType.length === 0) missing.set('DigitalSourceType', SOURCE_TYPE_URI + code);
  if (aiSystem !== null && values.AISystemUsed.length === 0) missing.set('AISystemUsed', aiSystem);
  return missing;
}

function newPacket(values: ReadonlyMap<Property, string>): string {
  return [
    '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="${RDF}">${newDescription(attributesOf(values, IPTC_PREFIX))}</rdf:RDF></x:xmpmeta>`,
    '<?xpacket end="w"?>',
  ].join('\n');
}

/** Declares its own prefixes, so that it means the same in any packet. */
function newDescription(attributes: string): string {
  return `<rdf:Description xmlns:rdf="${RDF}" rdf:about="" xmlns:${IPTC_PREFIX}="${IPTC_EXTENSION}"${attributes}/>`;
}

function attributesOf(values: ReadonlyMap<Property, string>, prefix: string): string {
  return Array.from(values, ([property, value]) => ` ${prefix}:${property}="${escapeXml(value)}"`).join('');
}

const ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

/** Text made safe inside an element and in an attribute with either quote. */
function escapeXml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? '');
}

/** An element that is open while the packet is read. */
interface OpenElement {
  /** `description` is only an `rdf:Description` right inside an `rdf:RDF`: the others describe something else. */
  readonly kind: 'rdf' | 'description' | 'other';
  /** The property it is, if one of the two, and whether of the image itself. */
  readonly property: Property | null;
  readonly isOfImage: boolean;
  readonly tag: StartTag;
  /** Whether RDF allows text in it, by its attributes: with others, strict readers skip the property or the packet. */
  readonly takesText: boolean;
  /** Its `rdf:resource`, which is its value instead of its text. */
  readonly resource: string | null;
  hasChildren: boolean;
  /** The start of its text, without the blanks before it. */
  text: string;
  isCut: boolean;
}

/** Reads a packet, or gives null for a blank one. The checks are those of the detector, with a lower cap on the length. */
async function readPacket(packet: Uint8Array): Promise<PacketFacts | null> {
  if (packet.length > MAX_PACKET_LENGTH) throw new Refusal('too_large');
  const xml = decodePacket(packet);
  if (xml === '') return null;
  const pause = async (): Promise<void> => {
    if (xml.length > STRETCH_LENGTH) await nextTask();
  };
  await pause();
  // Also here: the detector may have reached its caps on a file before this packet.
  if (parseXmp(packet).provenance.some(isRemoteManifestUri)) throw new Refusal('c2pa');

  const values: Record<Property, string[]> = { DigitalSourceType: [], AISystemUsed: [] };
  const blanks = new Map<Property, EditMaker | null>();
  let description: PacketFacts['description'] = null;
  let rdf: StartTag | null = null;
  let encoding: string | null = null;

  const tags = new StartTags(xml);
  const namespaces = new XmlNamespaces();
  const open: OpenElement[] = [];
  /** Those of `open` that are properties, whose text counts. */
  const openProperties: OpenElement[] = [];

  const found = (property: Property, value: string, isOfImage: boolean, fill: EditMaker | null): void => {
    if (value !== '') values[property].push(value);
    else if (isOfImage) blanks.set(property, blanks.has(property) ? null : fill);
  };

  const parser = new SaxesParser({ xmlns: false, position: false });
  parser.on('error', () => {
    throw new Damage('damaged_xmp');
  });

  parser.on('xmldecl', (declaration) => {
    encoding = declaration.encoding?.toLowerCase() ?? null;
  });

  parser.on('opentag', ({ name, attributes }) => {
    const element = namespaces.open(name, attributes);
    const tag = tags.next();
    const parent = open.at(-1);
    if (parent) parent.hasChildren = true;
    if (isExtensionNote(element) || element.attributes.some(isExtensionNote)) throw new Refusal('extended_xmp');

    const kind = kindOf(element, parent);
    if (kind === 'rdf') rdf ??= tag;
    if (kind === 'description') description ??= descriptionAt(tag, namespaces);

    // By the name as written: a tag has the attributes in the same order.
    for (const [index, [written, value]] of Object.entries(attributes).entries()) {
      const property = propertyNamed(written, namespaces);
      if (property) found(property, shorten(value), kind === 'description', tag.fillAttribute(index));
    }

    const property = propertyOf(element);
    const opened: OpenElement = {
      kind,
      property,
      isOfImage: parent?.kind === 'description',
      tag,
      // Those that only declare a namespace are not in the list.
      takesText: element.attributes.every(({ uri, local }) => uri === XML && local === 'lang'),
      resource: element.attributes.find(({ uri, local }) => uri === RDF && local === 'resource')?.value ?? null,
      hasChildren: false,
      text: '',
      isCut: false,
    };
    open.push(opened);
    if (property) openProperties.push(opened);
  });

  const addText = (text: string): void => {
    const isBlank = trimAscii(text) === '';
    for (const element of openProperties) {
      // Hundreds can be open, so what changes nothing must cost nothing.
      if (element.isCut || (isBlank && (element.text === '' || element.text.length === MAX_VALUE_LENGTH))) continue;
      addTo(element, text);
    }
  };
  parser.on('text', addText);
  parser.on('cdata', addText);

  parser.on('closetag', () => {
    namespaces.close();
    const element = open.pop();
    if (!element?.property) return;
    openProperties.pop();
    const { property, resource, tag, isOfImage, hasChildren, takesText } = element;
    const value = resource === null ? valueOf(element) : shorten(resource);
    found(property, value, isOfImage, takesText && !hasChildren ? tag.fillElement : null);
  });

  for (let at = 0; at < xml.length; at += STRETCH_LENGTH) {
    await pause();
    parser.write(xml.slice(at, at + STRETCH_LENGTH));
  }
  await pause();
  parser.close();
  return { values, blanks, encoding, description: description ?? (rdf && insideRdf(rdf)) };
}

function kindOf({ uri, local }: ExpandedName, parent: OpenElement | undefined): OpenElement['kind'] {
  if (uri !== RDF) return 'other';
  if (local === 'RDF') return 'rdf';
  return local === 'Description' && parent?.kind === 'rdf' ? 'description' : 'other';
}

function isExtensionNote({ uri, local }: ExpandedName): boolean {
  return uri === XMP_NOTE && local === 'HasExtendedXMP';
}

function propertyOf({ uri, local }: ExpandedName): Property | null {
  return uri === IPTC_EXTENSION && (local === 'DigitalSourceType' || local === 'AISystemUsed') ? local : null;
}

/** The property an attribute is, from its name as written. */
function propertyNamed(written: string, namespaces: XmlNamespaces): Property | null {
  const colon = written.indexOf(':');
  if (colon === -1) return null; // In no namespace.
  return propertyOf({ uri: namespaces.uriOf(written.slice(0, colon)) ?? '', local: written.slice(colon + 1) });
}

/** Adds text to a value up to its cap, and notes when there was more than blanks after it. */
function addTo(element: OpenElement, text: string): void {
  const more = element.text === '' ? text.replace(/^[\0 \t-\v\r]+/, '') : text;
  const room = MAX_VALUE_LENGTH - element.text.length;
  element.text += more.slice(0, room);
  element.isCut ||= trimAscii(more.slice(room)) !== '';
}

/**
 * The value of an element that ends, as one new string. V8 keeps text added
 * piece by piece as a chain of the pieces, which can take 30 times the memory,
 * and nested elements can leave tens of thousands of values.
 */
function valueOf({ text, isCut }: Pick<OpenElement, 'text' | 'isCut'>): string {
  return [...(isCut ? `${text}…` : trimAscii(text))].join('');
}

/** A value read whole, trimmed and cut in the same way. */
function shorten(value: string): string {
  return cutValue(trimAscii(value));
}

function cutValue(value: string): string {
  return value.length > MAX_VALUE_LENGTH ? `${value.slice(0, MAX_VALUE_LENGTH)}…` : value;
}

/** New attributes on a description that is there, with a prefix that means the same to what is inside it. */
function descriptionAt(tag: StartTag, namespaces: XmlNamespaces): PacketFacts['description'] {
  let prefix = IPTC_PREFIX;
  for (let count = 2; ![null, IPTC_EXTENSION].includes(namespaces.uriOf(prefix)); count++) prefix = IPTC_PREFIX + count;
  const declaration = namespaces.uriOf(prefix) === null ? ` xmlns:${prefix}="${IPTC_EXTENSION}"` : '';
  return { prefix, add: (attributes) => ({ from: tag.nameEnd, to: tag.nameEnd, text: declaration + attributes }) };
}

/** A new description in an `rdf:RDF` that has none. */
function insideRdf(rdf: StartTag): PacketFacts['description'] {
  return { prefix: IPTC_PREFIX, add: (attributes) => rdf.fillElement(newDescription(attributes)) };
}

/** Where the parts of one start tag are in the packet. */
class StartTag {
  readonly nameEnd: number;
  readonly #name: string;
  /** The first offset after the tag. */
  readonly #end: number;
  readonly #isSelfClosing: boolean;
  /** Where the value of each attribute is, without its quotes. */
  readonly #values: readonly (readonly [from: number, to: number])[];

  constructor(xml: string, start: number) {
    this.nameEnd = search(/[ \t\r\n/>]/g, xml, start);
    this.#name = xml.slice(start + 1, this.nameEnd);

    const values: [number, number][] = [];
    let at = this.nameEnd;
    while (true) {
      const next = search(/["'>]/g, xml, at);
      const quote = xml.charAt(next);
      if (quote === '>') {
        this.#end = next + 1;
        break;
      }
      const close = xml.indexOf(quote, next + 1);
      // Never in a packet the detector has read.
      if (quote === '' || close === -1) throw new Damage('damaged_xmp');
      values.push([next + 1, close]);
      at = close + 1;
    }
    this.#values = values;
    this.#isSelfClosing = xml.charAt(this.#end - 2) === '/';
  }

  get end(): number {
    return this.#end;
  }

  /** Puts text in place of the value of an attribute. */
  fillAttribute(index: number): EditMaker | null {
    const value = this.#values[index];
    return value ? (text) => ({ from: value[0], to: value[1], text }) : null;
  }

  /** Puts text, or an element, at the start of the element's content. */
  readonly fillElement: EditMaker = (text) =>
    this.#isSelfClosing
      ? { from: this.#end - 2, to: this.#end, text: `>${text}</${this.#name}>` }
      : { from: this.#end, to: this.#end, text };
}

/** How what is not a start tag opens and closes. */
const OTHER_MARKUP = [
  ['</', '>'],
  ['<?', '?>'],
  ['<!--', '-->'],
  ['<![CDATA[', ']]>'],
] as const;

/** Finds the start tags of a well-formed packet one after the other, as the parser meets them. */
class StartTags {
  readonly #xml: string;
  #at = 0;

  constructor(xml: string) {
    this.#xml = xml;
  }

  next(): StartTag {
    while (true) {
      const start = this.#xml.indexOf('<', this.#at);
      if (start === -1) throw new Damage('damaged_xmp');
      const other = OTHER_MARKUP.find(([opening]) => this.#xml.startsWith(opening, start));
      if (!other) {
        const tag = new StartTag(this.#xml, start);
        this.#at = tag.end;
        return tag;
      }
      const [opening, closing] = other;
      this.#at = this.#xml.indexOf(closing, start + opening.length) + closing.length;
    }
  }
}

/** The offset of the first match of a global `pattern` at or after `from`, or the end of the text. */
function search(pattern: RegExp, text: string, from: number): number {
  pattern.lastIndex = from;
  return pattern.exec(text)?.index ?? text.length;
}
