import packageJson from '../../package.json' with { type: 'json' };
import type { DetectionResult } from '../domain/detection-result.ts';
import { createSignal, type Signal } from '../domain/signal.ts';
import { cutUtf8 } from '../domain/text.ts';
import { deriveVerdict } from '../domain/verdict.ts';
import type { Container, ErrorReason } from '../domain/vocabulary.ts';
import { BoundedReader } from './bounded-reader.ts';
import { firstCreationDate } from './creation-date.ts';
import { Damage } from './damage.ts';
import { findContainerReader } from './formats.ts';
import { MetadataPayloads } from './payloads.ts';
import { parseXmp } from './xmp.ts';

/** The version of the plugin's detection rules this core follows. */
export const RULES_VERSION = '1.1';

/** Longest tool name kept, in UTF-8 bytes. */
const MAX_TOOL_LENGTH = 100;

/** What the parsers found in the intact containers of one file. */
interface Findings {
  readonly signals: Signal[];
  /** Values of the fields that state the software used. The first one is the result's tool. */
  readonly software: { readonly value: string; readonly container: Container }[];
  /** Raw creation dates, in order of preference. */
  readonly dates: string[];
}

/**
 * Reads the AI Markers one image file declares in its metadata. The file is
 * hostile input: it is read in bounded parts, and whatever is in it ends as a
 * Detection result, never as an exception.
 */
export async function detect(file: Blob | Uint8Array): Promise<DetectionResult> {
  try {
    const reader = new BoundedReader(file);
    if (reader.size === 0) return failed('empty_file');

    const readContainers = await findContainerReader(reader);
    if (!readContainers) return result({ status: 'unsupported' });

    const payloads = new MetadataPayloads();
    let damage: ErrorReason | null = null;
    try {
      await readContainers(reader, payloads);
    } catch (error) {
      damage = reasonOf(error);
    }

    const findings: Findings = { signals: [], software: [], dates: [] };

    // Each payload is parsed on its own, so that a damaged one spoils only itself.
    // The order decides which software is the tool and which date comes first:
    // C2PA, XMP, EXIF, IPTC, PNG text.
    for (const packet of payloads.xmp) {
      try {
        interpretXmp(packet, findings);
      } catch (error) {
        damage ??= reasonOf(error);
      }
    }

    return conclude(findings, damage);
  } catch (error) {
    return failed(error instanceof Damage ? error.reason : 'unexpected');
  }
}

/** The reason of a Damage. Any other error is a defect of ours, and fails the whole file. */
function reasonOf(error: unknown): ErrorReason {
  if (error instanceof Damage) return error.reason;
  throw error;
}

function interpretXmp(packet: Uint8Array, findings: Findings): void {
  const facts = parseXmp(packet);
  for (const value of facts.digitalSourceTypes) {
    findings.signals.push(createSignal('digital_source_type', value, 'xmp', 'high'));
  }
  for (const value of facts.software) findings.software.push({ value, container: 'xmp' });
  findings.dates.push(...facts.createDates.slice(0, 1));
}

/**
 * The result of what was found. After damage an AI Signal from an intact
 * container still stands, as a partial read; without one the file cannot be
 * called read, so the status is `error` and never `no_marker`.
 */
function conclude(findings: Findings, damage: ErrorReason | null): DetectionResult {
  const { signals, software, dates } = findings;
  const { status } = deriveVerdict(signals, 'unsigned');
  const isFailure = damage !== null && status === 'no_marker';

  return result({
    status: isFailure ? 'error' : status,
    signals,
    tool: software[0] ? cutUtf8(software[0].value, MAX_TOOL_LENGTH) : null,
    creation_date: firstCreationDate(dates),
    error: damage === null ? null : isFailure ? 'failed' : 'partial_read',
    error_reason: damage,
  });
}

function failed(reason: ErrorReason): DetectionResult {
  return result({ status: 'error', error: 'failed', error_reason: reason });
}

/** A Detection result where everything not given was not found. */
function result(found: Pick<DetectionResult, 'status'> & Partial<DetectionResult>): DetectionResult {
  return {
    signals: [],
    tool: null,
    ai_tools: [],
    creation_date: null,
    c2pa: { presence: 'none', readable: true, remote_manifest_uri: null },
    signature_state: 'unsigned',
    ingredient_failure: false,
    skipped_text: [],
    error: null,
    error_reason: null,
    detector_version: packageJson.version,
    rules_version: RULES_VERSION,
    ...found,
  };
}
