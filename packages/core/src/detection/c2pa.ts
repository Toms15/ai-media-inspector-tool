import { createSignal, type Signal } from '../domain/signal.ts';
import { cutUtf8, decodeUtf8, trimAscii } from '../domain/text.ts';
import type { Scope } from '../domain/vocabulary.ts';
import { latin1Bytes, latin1Text } from './bytes.ts';
import { decodeCbor, type Decoded, type DecodedMap, MAX_ITEMS } from './cbor.ts';
import { Damage } from './damage.ts';
import { type Content, type Manifest, splitStore } from './jumbf.ts';
import { hasMoreItems, parseStrictJson, strictUtf8 } from './strict-json.ts';

/** Longest chain of ingredients followed from the active manifest. */
const MAX_CHAIN = 8;

/** Most distinct Signals of one store. More are Damage: dropping one could change the status. */
const MAX_SIGNALS = 64;

/** Deepest nesting of arrays and objects in a JSON assertion. The plugin's 32 also counts the values in them. */
const MAX_JSON_NESTING = 31;

/** Longest value kept, in UTF-8 bytes. A Signal and the tool are cut further. */
const MAX_VALUE_LENGTH = 1024;

const ACTIONS: readonly string[] = ['c2pa.actions', 'c2pa.actions.v2'];
const INGREDIENTS: readonly string[] = ['c2pa.ingredient', 'c2pa.ingredient.v2', 'c2pa.ingredient.v3'];
const AI_DISCLOSURES: readonly string[] = ['c2pa.ai-disclosure', 'c2pa.ai-disclosure.ingredient'];

const RELATIONSHIPS: ReadonlyMap<unknown, Scope> = new Map([
  ['parentOf', 'parent_of'],
  ['componentOf', 'component_of'],
]);

/** The parts of a manifest store the detector uses. */
export interface C2paFacts {
  readonly signals: readonly Signal[];
  /** The claim generator of the active manifest. */
  readonly generator: string | null;
  /** Whether every manifest could be read: a compressed one cannot. */
  readonly isReadable: boolean;
}

/**
 * Reads what a manifest store declares (plugin ADR 0009). The active manifest
 * is the last one. Each ingredient takes its Scope from its relationship, and
 * so does the manifest it points to, which is read the same way. A manifest no
 * ingredient reaches is an ingredient whose relationship cannot be told.
 *
 * The signature is not checked, and no URI is followed outside the store.
 */
export function parseC2pa(store: Uint8Array): C2paFacts {
  const manifests = splitStore(store);
  const isReadable = !manifests.some(({ isCompressed }) => isCompressed);
  const active = manifests.at(-1);
  if (!active || active.isCompressed) return { signals: [], generator: null, isReadable };

  const byLabel = new Map<string, Manifest | null>();
  // A label two manifests share points to neither.
  for (const manifest of manifests) byLabel.set(manifest.label, byLabel.has(manifest.label) ? null : manifest);

  const signals = new Map<string, Signal>();
  const addSourceType = (value: string, scope: Scope): void => {
    const signal = createSignal('digital_source_type', keptText(value), 'c2pa', 'high', scope);
    signals.set([signal.kind, scope, signal.value].join('\0'), signal);
    if (signals.size > MAX_SIGNALS) throw new Damage('over_limit');
  };

  const readOwnAssertions = (manifest: Manifest, scope: Scope): void => {
    for (const { label, content } of manifest.assertions) {
      const name = baseLabel(label);
      if (ACTIONS.includes(name)) {
        for (const value of actionSourceTypes(decode(content))) addSourceType(value, scope);
      } else if (AI_DISCLOSURES.includes(name)) {
        // Its Signal is #26's, but a damaged one already is damage.
        decode(content);
      }
    }
  };

  // Each manifest is read once, so a loop of references ends. The recursion is bounded by MAX_CHAIN.
  const visited = new Set<Manifest>();
  const readManifest = (manifest: Manifest, scope: Scope, depth: number): void => {
    visited.add(manifest);
    readOwnAssertions(manifest, scope);

    for (const { label, content } of manifest.assertions) {
      if (!INGREDIENTS.includes(baseLabel(label))) continue;

      const { ingredientScope, sourceType, targetLabel } = readIngredient(content, scope);
      if (sourceType !== null) addSourceType(sourceType, ingredientScope);

      const target = targetLabel === null ? null : byLabel.get(targetLabel);
      if (target && !target.isCompressed && !visited.has(target) && depth < MAX_CHAIN) {
        readManifest(target, ingredientScope, depth + 1);
      }
    }
  };

  readManifest(active, 'active', 0);
  for (const manifest of manifests) {
    if (!visited.has(manifest)) readOwnAssertions(manifest, 'ingredient');
  }

  return { signals: [...signals.values()], generator: claimGenerator(active.claim), isReadable };
}

/** An assertion label without its instance number, as in `c2pa.actions__2`. */
function baseLabel(label: string): string {
  return label.replace(/__[0-9]+$/, '');
}

/** The parts used of an ingredient assertion. */
interface Ingredient {
  readonly ingredientScope: Scope;
  readonly sourceType: string | null;
  /** The label of the manifest it points to. */
  readonly targetLabel: string | null;
}

/**
 * Reads an ingredient assertion of a manifest with the Scope `outer`. The rest
 * of it can take all the memory its caps allow, so it is not held while the
 * chain is followed.
 */
function readIngredient(content: Content, outer: Scope): Ingredient {
  const ingredient = decode(content);
  const sourceType = field(ingredient, 'digitalSourceType');
  return {
    ingredientScope: combineScopes(outer, field(ingredient, 'relationship')),
    sourceType: typeof sourceType === 'string' ? sourceType : null,
    targetLabel: referencedLabel(field(ingredient, 'activeManifest') ?? field(ingredient, 'c2pa_manifest')),
  };
}

/**
 * The Scope of an ingredient of a manifest: a parent's parent is still a
 * parent, a component along the way makes a component, and a relationship
 * that cannot be told stays so.
 */
function combineScopes(outer: Scope, relationship: Decoded): Scope {
  const own = RELATIONSHIPS.get(relationship) ?? 'ingredient';
  if (outer === 'active' || outer === 'parent_of') return own;
  return outer === 'ingredient' || own === 'ingredient' ? 'ingredient' : 'component_of';
}

/**
 * The distinct Digital Source Types of the actions: an action's own, else the
 * one of the last template with its name, else of the last one named `*`.
 */
function actionSourceTypes(assertion: Decoded): ReadonlySet<string> {
  const templates = new Map<string, string>();
  for (const template of maps(field(assertion, 'templates'))) {
    const name = field(template, 'action');
    const value = field(template, 'digitalSourceType');
    if (typeof name === 'string' && typeof value === 'string') templates.set(name, value);
  }

  const values = new Set<string>();
  for (const action of maps(field(assertion, 'actions'))) {
    const name = field(action, 'action');
    const value =
      field(action, 'digitalSourceType') ?? templates.get(typeof name === 'string' ? name : '') ?? templates.get('*');
    if (typeof value === 'string') values.add(value);
  }
  return values;
}

/** The manifest label in a reference to a manifest of the same store, or null for any other reference. */
function referencedLabel(reference: Decoded): string | null {
  const url = field(reference, 'url');
  if (typeof url !== 'string') return null;
  return /^self#jumbf=\/*c2pa\/([^/]*)/.exec(url)?.[1] ?? null;
}

/** The generator a claim names: in one string (v1), or as a name and maybe a version (v2), which may be in a list. */
function claimGenerator(claim: Content | null): string | null {
  if (!claim) return null;

  const map = decode(claim);
  const generator = field(map, 'claim_generator');
  if (typeof generator === 'string' && trimAscii(generator) !== '') return keptText(trimAscii(generator));

  const listed = field(map, 'claim_generator_info');
  const info = Array.isArray(listed) ? (listed[0] ?? null) : listed;
  const name = field(info, 'name');
  if (typeof name !== 'string' || trimAscii(name) === '') return null;
  const version = field(info, 'version');
  return keptText(trimAscii(typeof version === 'string' ? `${name} ${version}` : name));
}

/** The start of a decoded string, as text. It is cut first: the same long string can be used many times. */
function keptText(value: string): string {
  // A character that starts within the limit ends at most 3 bytes past it.
  return cutUtf8(decodeUtf8(latin1Bytes(value.slice(0, MAX_VALUE_LENGTH + 3))), MAX_VALUE_LENGTH);
}

/** The value of a map's key; null without it, or when `value` is no map. */
function field(value: Decoded, key: string): Decoded {
  return value instanceof Map ? ((value as DecodedMap).get(key) ?? null) : null;
}

/**
 * The maps in a list, or among the values of a map as in the plugin. A list in
 * it counts as a map without keys. Only a map in a list's place can differ from
 * the plugin, when its keys are whole numbers: JavaScript lists those of a JSON
 * object in numeric order, and a PHP array takes them for positions.
 */
function maps(value: Decoded): readonly Decoded[] {
  const values = value instanceof Map ? [...(value as DecodedMap).values()] : Array.isArray(value) ? value : [];
  return values.filter((item) => typeof item === 'object' && item !== null);
}

function decode({ type, bytes }: Content): Decoded {
  return type === 'cbor' ? decodeCbor(bytes) : decodeJson(bytes);
}

/**
 * Decodes the JSON of a claim or an assertion into the same values as CBOR.
 * Its items are counted first, as in the plugin, so that a box over the cap
 * costs no more than the scan, whatever else is wrong with it.
 */
function decodeJson(bytes: Uint8Array): Decoded {
  if (hasMoreItems(bytes, MAX_ITEMS)) throw new Damage('over_limit');

  let json: unknown;
  try {
    json = parseStrictJson(strictUtf8(bytes), MAX_JSON_NESTING);
  } catch (error) {
    throw error instanceof Damage ? error : new Damage('damaged_c2pa');
  }
  return convertJson(json);
}

const EMPTY_MAP: DecodedMap = new Map();

/** Its recursion is bounded by MAX_JSON_NESTING. */
function convertJson(value: unknown): Decoded {
  if (typeof value === 'string') return byteText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value !== 'object' || value === null) return null;

  if (Array.isArray(value)) return value.map(convertJson);
  const entries = Object.entries(value);
  // Shared, since a file can hold a million of them.
  if (entries.length === 0) return EMPTY_MAP;
  return new Map(entries.map(([key, item]) => [byteText(key), convertJson(item)]));
}

/** A string's UTF-8 bytes, one character each. */
function byteText(text: string): string {
  return latin1Text(new TextEncoder().encode(text));
}
