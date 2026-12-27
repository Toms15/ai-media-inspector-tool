import {
  deriveVerdict,
  type Container,
  type DetectionResult,
  type Signal,
  type SignatureState,
  type SkippedText,
  type Verdict,
} from '@imprinta/core';

/*
 * What the provenance metadata of a file tells, by the rules of plugin ADR 0017.
 */

/** The containers where a Digital Source Type counts as IPTC: the XMP, and the PNG property chunks, which are copies of it. */
const IPTC_CONTAINERS: ReadonlySet<Container> = new Set(['xmp', 'png_property']);

/**
 * Container and name of what, once skipped, leaves unknown whether the file has
 * a Digital Source Type that counts as IPTC: that property in a PNG chunk of its
 * own, or a whole XMP packet, in its PNG chunk or in a raw profile.
 */
const SOURCE_TYPE_PLACES: readonly SkippedText[] = [
  { container: 'png_property', field: 'DigitalSourceType' },
  { container: 'xmp', field: 'XML:com.adobe.xmp' },
  { container: 'xmp', field: 'Raw profile type xmp' },
];

/** Which of the two provenance standards a file carries, whatever they say. */
export type ProvenanceCombination = 'iptc_and_c2pa' | 'iptc_only' | 'c2pa_only' | 'neither';

/** What IPTC, or C2PA, says of a file. */
export type Declaration =
  | 'declares_ai'
  /** Present, and gives `review` at most, such as an ambiguous value. */
  | 'asks_for_review'
  | 'present'
  /** Present, with a C2PA AI disclosure and nothing stronger: it cannot be said not to declare AI. */
  | 'disclosure'
  /** An embedded manifest store that could not be read in full, and gave no declaration of AI. */
  | 'unreadable'
  /** Only a Remote manifest reference, which is never retrieved. */
  | 'remote'
  | 'absent'
  /** Not found, in a file that was not read in full; for IPTC, also when a Digital Source Type, or an XMP packet that could hold one, was skipped as unreadable. */
  | 'unknown';

/** Whether a file was read in full, so that what was not found can be called absent. */
export function isReadInFull({ status, error }: DetectionResult): boolean {
  return error === null && status !== 'unsupported';
}

/** What decided the status: null when the Signals do not give it, as with an `error`. */
export function decidingVerdict(result: DetectionResult): Verdict | null {
  const verdict = deriveVerdict(result.signals, result.signature_state, result.ingredient_failure);
  return verdict.status === result.status ? verdict : null;
}

/** The Provenance combination of a file: null when nothing was found, and IPTC or C2PA cannot be called absent. */
export function combinationOf(result: DetectionResult): ProvenanceCombination | null {
  const hasC2pa = result.c2pa.presence !== 'none';
  const iptc = iptcDeclaration(result);
  if (iptc !== 'absent' && iptc !== 'unknown') return hasC2pa ? 'iptc_and_c2pa' : 'iptc_only';
  if (hasC2pa) return 'c2pa_only';
  // Not known in a file that was not read in full, so this covers C2PA too.
  return iptc === 'absent' ? 'neither' : null;
}

/** Whether the only C2PA of a file is a Remote manifest reference: what it says was not read, and may be more. */
export function isC2paOnline({ c2pa }: DetectionResult): boolean {
  return c2pa.presence === 'remote_reference';
}

/** What the IPTC Digital Source Type of a file says. When one, or an XMP packet that could hold one, was skipped, it is not known. */
export function iptcDeclaration(result: DetectionResult): Declaration {
  const sourceTypes = iptcSourceTypes(result);
  if (sourceTypes.length > 0) return declared(sourceTypes, 'unsigned');
  return isSourceTypeSkipped(result) ? 'unknown' : notFound(result);
}

/** What the C2PA of a file says, its ingredients included. */
export function c2paDeclaration(result: DetectionResult): Declaration {
  const { signals, c2pa, signature_state, ingredient_failure } = result;
  if (c2pa.presence === 'none') return notFound(result);
  if (isC2paOnline(result)) return 'remote';

  const sourceTypes = signals.filter((signal) => isSourceType(signal) && signal.container === 'c2pa');
  const declaration = declared(sourceTypes, signature_state, ingredient_failure);
  if (declaration !== 'declares_ai' && !c2pa.readable) return 'unreadable';
  const hasDisclosure = signals.some(({ kind }) => kind === 'ai_disclosure');
  return declaration === 'present' && hasDisclosure ? 'disclosure' : declaration;
}

export function isSourceType({ kind }: Signal): boolean {
  return kind === 'digital_source_type';
}

function iptcSourceTypes({ signals }: DetectionResult): readonly Signal[] {
  return signals.filter((signal) => isSourceType(signal) && IPTC_CONTAINERS.has(signal.container));
}

/**
 * Whether a Digital Source Type, or an XMP packet that could hold one, was
 * skipped as unreadable. Only in a PNG can they be: other damaged XMP is damage
 * to the file, which is then not read in full.
 */
function isSourceTypeSkipped({ skipped_text: skipped }: DetectionResult): boolean {
  return skipped.some(({ container, field }) => SOURCE_TYPE_PLACES.some((place) => place.container === container && place.field === field));
}

function notFound(result: DetectionResult): Declaration {
  return isReadInFull(result) ? 'absent' : 'unknown';
}

/** What a standard that is present says, by its own Digital Source Types alone. */
function declared(sourceTypes: readonly Signal[], state: SignatureState, ingredientFailure = false): Declaration {
  const { status } = deriveVerdict(sourceTypes, state, ingredientFailure);
  if (status === 'no_marker') return 'present';
  return status === 'review' ? 'asks_for_review' : 'declares_ai';
}
