import { BoundedReader } from '../detection/bounded-reader.ts';
import { Damage } from '../detection/damage.ts';
import { detect } from '../detection/detect.ts';
import { HEAD_LENGTH, isJpeg, isPng, isWebp } from '../detection/formats.ts';
import type { DetectionResult } from '../domain/detection-result.ts';
import { isOverUtf8, trimAscii } from '../domain/text.ts';
import type { DetectedStatus } from '../domain/vocabulary.ts';
import { markJpeg } from './jpeg.ts';
import { markPng } from './png.ts';
import { Refusal, type RefusalReason } from './refusal.ts';
import { markWebp } from './webp.ts';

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
  /** `existing` is the value in the file that differs, untrusted text, when it is the reason. */
  | { readonly outcome: 'refused'; readonly reason: RefusalReason; readonly existing: string | null };

/** A piece of the marked file: new bytes, or a range of the source, which is never held in memory. */
export type Part = Uint8Array<ArrayBuffer> | { readonly from: number; readonly to: number };

/**
 * Walks one image format, checking every length, and gives the parts of the
 * marked file, or null when the source already carries the values. Throws a
 * Refusal or Damage.
 */
export type FormatWriter = (file: BoundedReader, declaration: Declaration) => Promise<readonly Part[] | null>;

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
 * its first bytes tell: what there is to know before offering it. `mark` can
 * still refuse the file, and says why.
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
    if (error instanceof Refusal) return { outcome: 'refused', reason: error.reason, existing: error.existing };
    if (error instanceof Damage) return { outcome: 'refused', reason: reasonOf(error), existing: null };
    throw error;
  }
}

/** The source with the values added, or null when it already carries them. */
async function markedFile(source: Blob, declaration: Declaration): Promise<Blob | null> {
  const reader = new BoundedReader(source);
  const write = await findWriter(reader);
  if (!write) throw new Refusal('unsupported_format');

  const { status, c2pa, signals } = await detect(source);
  if (c2pa.presence !== 'none') throw new Refusal('c2pa');

  // Before the status, so that a value that differs is the reason given. It also
  // looks for C2PA itself: the detector finds none in a JPEG cut too early.
  const parts = await write(reader, declaration);
  if (parts === null && status === declaration.origin) return null;
  if (isDeclared(status)) {
    const hasName = signals.some(({ kind, value }) => kind === 'iptc_ai_field' && value === 'AISystemUsed');
    const lacksOnlyName = status === declaration.origin && declaration.aiSystem !== null && !hasName;
    throw new Refusal(lacksOnlyName ? 'already_marked_without_name' : 'already_marked');
  }
  if (parts === null) throw new Refusal('not_confirmed');

  return new Blob(
    parts.map((part) => (part instanceof Uint8Array ? part : source.slice(part.from, part.to))),
    { type: source.type },
  );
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
function isDeclared(status: DetectedStatus): boolean {
  return status === 'generated' || status === 'edited';
}

async function findWriter(file: BoundedReader): Promise<FormatWriter | null> {
  const head = await file.read(0, Math.min(HEAD_LENGTH, file.size));
  if (isJpeg(head)) return markJpeg;
  if (isPng(head)) return markPng;
  return isWebp(head) ? markWebp : null;
}

function reasonOf({ reason }: Damage): RefusalReason {
  if (reason === 'unreadable_file') return 'unreadable';
  return reason === 'over_limit' ? 'too_large' : 'malformed';
}
