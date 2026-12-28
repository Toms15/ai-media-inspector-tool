import { isOverUtf8 } from '../domain/text.ts';
import { Damage } from './damage.ts';

/** Longest namespace URI accepted by the detector, in UTF-8 bytes once references are resolved. */
const MAX_URI_LENGTH = 1024;

/**
 * Longest name accepted, in UTF-8 bytes, a prefix and its local name each
 * counted on its own: the limit of libxml, which the plugin's detector uses.
 */
const MAX_NAME_LENGTH = 50_000;

export const XML = 'http://www.w3.org/XML/1998/namespace';
const XMLNS = 'http://www.w3.org/2000/xmlns/';

/**
 * How the part of a name after its prefix must start: NameStartChar of XML 1.0
 * (fifth edition, production 4) without the colon, as Namespaces in XML asks.
 * The parser checks every other character of a name, but not this one.
 */
const LOCAL_NAME_START =
  /^[A-Z_a-z\u{C0}-\u{D6}\u{D8}-\u{F6}\u{F8}-\u{2FF}\u{370}-\u{37D}\u{37F}-\u{1FFF}\u{200C}\u{200D}\u{2070}-\u{218F}\u{2C00}-\u{2FEF}\u{3001}-\u{D7FF}\u{F900}-\u{FDCF}\u{FDF0}-\u{FFFD}\u{10000}-\u{EFFFF}]/u;

/** A name with its prefix resolved. The URI is empty for a name in no namespace. */
export interface ExpandedName {
  readonly uri: string;
  readonly local: string;
}

export interface Attribute extends ExpandedName {
  readonly value: string;
}

export interface Element extends ExpandedName {
  readonly attributes: readonly Attribute[];
}

/** One namespace of the packet. Its number stands for the URI, which may be long, when names are compared. */
interface Namespace {
  readonly uri: string;
  readonly id: number;
}

/**
 * Namespaces in XML 1.0 over the tags of a parser that leaves names alone.
 * The parser's own support trims every URI, so that it refuses one made only of
 * white space and confuses two that differ by it, and copies the URI for every
 * name. Here a URI is any text, compared as it is, and its length costs nothing
 * after its declaration.
 */
export class XmlNamespaces {
  readonly #byUri = new Map<string, Namespace>();
  /** What each prefix is bound to, the innermost declaration last. The default namespace has an empty prefix. */
  readonly #bindings = new Map<string, Namespace[]>();
  /** The prefixes each open element declares. */
  readonly #declared: string[][] = [];
  #hasLongUri = false;

  constructor() {
    this.#bindings.set('', [this.#namespace('')]);
    this.#bindings.set('xml', [this.#namespace(XML)]);
  }

  /** Whether a URI declared so far is over its cap. Left to the caller, since a fault in the same tag comes before it. */
  get hasLongUri(): boolean {
    return this.#hasLongUri;
  }

  /** The element of a start tag. Throws Damage when it breaks the rules of namespaces, or a name is over its cap. */
  open(tagName: string, written: Readonly<Record<string, string>>): Element {
    const names = Object.entries(written).map(([name, value]) => ({ ...split(name), value }));

    // A declaration also holds for the names before it in the tag.
    const declared: string[] = [];
    for (const { prefix, local, value } of names) {
      if (prefix === 'xmlns') declared.push(this.#declare(local, value));
      else if (prefix === '' && local === 'xmlns') declared.push(this.#declare('', value));
    }
    this.#declared.push(declared);

    const seen = new Set<string>();
    const attributes: Attribute[] = [];
    for (const { prefix, local, value } of names) {
      if (prefix === 'xmlns') continue;
      if (prefix === '') {
        // The parser already refuses the same written name twice.
        attributes.push({ uri: '', local, value });
        continue;
      }
      const { uri, id } = this.#resolve(prefix);
      const key = `${id} ${local}`;
      if (seen.has(key)) throw new Damage('damaged_xmp');
      seen.add(key);
      attributes.push({ uri, local, value });
    }

    const { prefix, local } = split(tagName);
    return { uri: this.#resolve(prefix).uri, local, attributes };
  }

  /** What a prefix is bound to where the innermost open element is, or null when it is not bound. */
  uriOf(prefix: string): string | null {
    return this.#bindings.get(prefix)?.at(-1)?.uri ?? null;
  }

  /** Ends the scope of the innermost open element. */
  close(): void {
    for (const prefix of this.#declared.pop() ?? []) this.#bindings.get(prefix)?.pop();
  }

  #declare(prefix: string, uri: string): string {
    this.#hasLongUri ||= isOverUtf8(uri, MAX_URI_LENGTH);

    const isAllowed =
      prefix === 'xml' ? uri === XML : prefix !== 'xmlns' && uri !== XML && uri !== XMLNS && (uri !== '' || prefix === '');
    if (!isAllowed) throw new Damage('damaged_xmp');

    const namespace = this.#namespace(uri);
    const bound = this.#bindings.get(prefix);
    if (bound) bound.push(namespace);
    else this.#bindings.set(prefix, [namespace]);
    return prefix;
  }

  #resolve(prefix: string): Namespace {
    const namespace = this.#bindings.get(prefix)?.at(-1);
    if (!namespace) throw new Damage('damaged_xmp');
    return namespace;
  }

  #namespace(uri: string): Namespace {
    let namespace = this.#byUri.get(uri);
    if (!namespace) {
      namespace = { uri, id: this.#byUri.size };
      this.#byUri.set(uri, namespace);
    }
    return namespace;
  }
}

/** The two parts of a name, which may hold one colon, with a part on each side. */
function split(name: string): { prefix: string; local: string } {
  const colon = name.indexOf(':');
  const local = name.slice(colon + 1);
  if (colon === 0 || local.includes(':') || !LOCAL_NAME_START.test(local)) throw new Damage('damaged_xmp');
  const prefix = name.slice(0, Math.max(colon, 0));
  checkNameLength(prefix);
  checkNameLength(local);
  return { prefix, local };
}

/**
 * Refuses a prefix, a local name or the name of a processing instruction that is
 * over the cap. For the plugin, whose parser sets it, that is damage and not a limit.
 */
export function checkNameLength(name: string): void {
  if (isOverUtf8(name, MAX_NAME_LENGTH)) throw new Damage('damaged_xmp');
}
