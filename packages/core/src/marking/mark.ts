import { BoundedReader } from '../detection/bounded-reader.ts';
import { Damage } from '../detection/damage.ts';
import { detect } from '../detection/detect.ts';
import { HEAD_LENGTH, isJpeg, isPng, isWebp } from '../detection/formats.ts';
import type { DetectionResult } from '../domain/detection-result.ts';
import { isOverUtf8, trimAscii } from '../domain/text.ts';
import type { DetectedStatus } from '../domain/vocabulary.ts';
import { jpegWriter } from './jpeg.ts';
import { pngWriter } from './png.ts';
import { Refusal, type RefusalReason } from './refusal.ts';
import { webpWriter } from './webp.ts';

/** What a person declares about an image. */
export interface Declaration {
  readonly origin: 'generated' | 'edited';
  /** Name of the AI system used, one that `isAiSystemName` accepts, or null to add none. */
  readonly aiSystem: string | null;
}

export type MarkOutcome =
  /** `file` is the source with the marker added. It reads the source only when it is read itself. */
  | { readonly outcome: 'marked'; readonly file: Blob }
  /** The source already carries what is declared: there is nothing to write. */
  | { readonly outcome: 'unchanged' }
  | Refused;

export interface Refused {
  readonly outcome: 'refused';
  readonly reason: RefusalReason;
  /** The value in the file that differs, untrusted text, when it is the reason. */
  readonly existing: string | null;
}

/** A piece of the marked file: new bytes, or a range of the source, which is never held in memory. */
export type Part = Uint8Array<ArrayBuffer> | { readonly from: number; readonly to: number };

/**
 * The parts of the marked file for one declaration, or null when the source
 * already carries the values. Throws a Refusal or Damage.
 */
export type Writer = (declaration: Declaration) => readonly Part[] | null;

/**
 * Walks one image format, checking every length, and gives its writer. All that
 * is read from the file is read here. Throws a Refusal or Damage for what no
 * declaration can change.
 */
type FormatWriter = (file: BoundedReader) => Promise<Writer>;

/** Longest name of an AI system, in UTF-8 bytes: the plugin's limit. */
const MAX_AI_SYSTEM_LENGTH = 200;

/** Whether a name can be written as the AI system used: not blank, without control characters, and within its limit. */
export function isAiSystemName(name: string): boolean {
  // XML 1.0 has no place for a lone surrogate or for the last two.
  const isPlain = name.isWellFormed() && !/[\p{Cc}\uFFFE\uFFFF]/u.test(name);
  return isPlain && trimAscii(name) !== '' && !isOverUtf8(trimAscii(name), MAX_AI_SYSTEM_LENGTH);
}

/**
 * Whether Marker writing is for an image, by its Detection result and the format
 * its first bytes tell. The file can still be refused: `findRefusal` tells
 * when it is whatever is declared, and `mark` in the end.
 */
export async function isMarkable(source: Blob, { status }: DetectionResult): Promise<boolean> {
  if (isDeclared(status) || status === 'unsupported') return false;
  try {
    return (await findWriter(new BoundedReader(source))) !== null;
  } catch (error) {
    if (error instanceof Damage) return false;
    throw error;
  }
}

/**
 * The refusal `mark` ends with whatever is declared, or null when that depends
 * on the declaration. `detected` is the Detection result of the same file.
 *
 * It keeps no list of such refusals: it does what `mark` does with the least
 * that can be declared, either origin and no name, up to the parts of the
 * marked file. A name is only one more thing that can be refused. It cannot
 * tell `not_confirmed`, which takes a marked file, nor a refusal whose reason
 * changes with the origin: those come from `mark`.
 */
export async function findRefusal(source: Blob, detected: DetectionResult): Promise<Refused | null> {
  const refusals: Refused[] = [];
  try {
    const write = await writerFor(source, detected);
    for (const origin of ['generated', 'edited'] as const) {
      try {
        write({ origin, aiSystem: null });
        return null;
      } catch (error) {
        refusals.push(refusedFor(error));
      }
    }
  } catch (error) {
    return refusedFor(error);
  }
  const [first, second] = refusals;
  return first && first.reason === second?.reason && first.existing === second.existing ? first : null;
}

/**
 * Marker writing (ADR 0003): adds the Digital Source Type a person declares,
 * and the AI system if named, to the XMP of a JPEG, a PNG or a WebP. It only
 * adds, by the rules of plugin ADR 0018, and never changes `source`: the marked
 * file is a new Blob, already read back by the detector.
 *
 * Throws a RangeError for a name that `isAiSystemName` refuses. Whatever is in
 * the file ends as an outcome.
 */
export async function mark(source: Blob, { origin, aiSystem }: Declaration): Promise<MarkOutcome> {
  if (aiSystem !== null && !isAiSystemName(aiSystem)) throw new RangeError('Not a name that can be written.');
  const declaration = { origin, aiSystem: aiSystem === null ? null : trimAscii(aiSystem) };

  try {
    const file = await markedFile(source, declaration);
    if (file === null) return { outcome: 'unchanged' };
    if (!(await isConfirmed(file, declaration))) throw new Refusal('not_confirmed');
    return { outcome: 'marked', file };
  } catch (error) {
    return refusedFor(error);
  }
}

/** The source with the values added, or null when it already carries them. */
async function markedFile(source: Blob, declaration: Declaration): Promise<Blob | null> {
  const write = await writerFor(source, await detect(source));
  const parts = write(declaration);
  if (parts === null) return null;

  return new Blob(
    parts.map((part) => (part instanceof Uint8Array ? part : source.slice(part.from, part.to))),
    { type: source.type },
  );
}

/** The writer of a file, with the rules that hold for every format. */
async function writerFor(source: Blob, { status, c2pa, signals }: DetectionResult): Promise<Writer> {
  const reader = new BoundedReader(source);
  const formatWriter = await findWriter(reader);
  if (!formatWriter) throw new Refusal('unsupported_format');
  if (c2pa.presence !== 'none') throw new Refusal('c2pa');
  // It also looks for C2PA itself: the detector finds none in a JPEG cut too early.
  const write = await formatWriter(reader);

  return (declaration) => {
    // Before the status, so that a value that differs is the reason given.
    const parts = write(declaration);
    if (parts === null && status === declaration.origin) return null;
    if (isDeclared(status)) {
      const hasName = signals.some(({ kind, value }) => kind === 'iptc_ai_field' && value === 'AISystemUsed');
      const lacksOnlyName = status === declaration.origin && declaration.aiSystem !== null && !hasName;
      throw new Refusal(lacksOnlyName ? 'already_marked_without_name' : 'already_marked');
    }
    if (parts === null) throw new Refusal('not_confirmed');
    return parts;
  };
}

/** Whether the detector reads the declared status in a marked file, and the writer finds nothing left to add. */
async function isConfirmed(file: Blob, declaration: Declaration): Promise<boolean> {
  try {
    return (await markedFile(file, declaration)) === null;
  } catch (error) {
    if (error instanceof Refusal || (error instanceof Damage && error.reason !== 'unreadable_file')) return false;
    throw error;
  }
}

/** Whether a Detected status already says what Marker writing would add. */
export function isDeclared(status: DetectedStatus): boolean {
  return status === 'generated' || status === 'edited';
}

async function findWriter(file: BoundedReader): Promise<FormatWriter | null> {
  const head = await file.read(0, Math.min(HEAD_LENGTH, file.size));
  if (isJpeg(head)) return jpegWriter;
  if (isPng(head)) return pngWriter;
  return isWebp(head) ? webpWriter : null;
}

/** The refusal an error stands for. Any other error is a defect of ours. */
function refusedFor(error: unknown): Refused {
  if (error instanceof Refusal) return { outcome: 'refused', reason: error.reason, existing: error.existing };
  if (error instanceof Damage) return { outcome: 'refused', reason: reasonOf(error), existing: null };
  throw error;
}

function reasonOf({ reason }: Damage): RefusalReason {
  if (reason === 'unreadable_file') return 'unreadable';
  return reason === 'over_limit' ? 'too_large' : 'malformed';
}
