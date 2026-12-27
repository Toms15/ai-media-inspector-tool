import packageJson from '../../package.json' with { type: 'json' };
import type { C2paProvenance, DetectionResult } from '../domain/detection-result.ts';
import { isRemoteManifestUri } from '../domain/remote-manifest.ts';
import { createSignal, type Signal } from '../domain/signal.ts';
import { cutUtf8 } from '../domain/text.ts';
import { deriveVerdict } from '../domain/verdict.ts';
import type { AigcLabel, Container, ErrorReason } from '../domain/vocabulary.ts';
import { mostSpecificTool, toolNamed } from './ai-tools.ts';
import { BoundedReader } from './bounded-reader.ts';
import { parseC2pa } from './c2pa.ts';
import { firstCreationDate } from './creation-date.ts';
import { Damage } from './damage.ts';
import { parseExif } from './exif.ts';
import { findContainerReader } from './formats.ts';
import { parseIim } from './iptc.ts';
import { decodeField, findKnownGenerators, MAX_SEARCHED_LENGTH } from './known-generators.ts';
import { MentionSearch } from './mention-search.ts';
import { MetadataPayloads } from './payloads.ts';
import { readPngProperties } from './png-properties.ts';
import { parseXmp, type XmpFacts } from './xmp.ts';

/** The version of this core. */
export const DETECTOR_VERSION: string = packageJson.version;

/** The version of the plugin's detection rules this core follows. */
export const RULES_VERSION = '1.2';

/** Longest tool name kept, in UTF-8 bytes. */
const MAX_TOOL_LENGTH = 100;

/** The IPTC AI fields that say AI was used. The other ones are information only (plugin ADR 0016). */
const IPTC_AI_CLAIMS: readonly string[] = ['AISystemUsed', 'AIPromptInformation'];

/** The result of a file that could not even be opened, so that there is nothing to call `detect` with. */
export const UNREADABLE: DetectionResult = failed('unreadable_file');

/** What the parsers found in the intact containers of one file. */
interface Findings {
  readonly signals: Signal[];
  /** Trimmed values of the fields that state the software used. The first one that is not blank is the result's tool. */
  readonly software: {
    readonly value: string;
    readonly container: Container;
    /** What tells the value from another one, when `value` is its start and the rest counts too. */
    readonly key?: string;
  }[];
  /** Raw creation dates, in order of preference. */
  readonly dates: string[];
  /** Names of the IPTC AI fields filled in, in the XMP. */
  readonly iptcAiFields: Set<string>;
  /** Names of the AI tools found. */
  readonly aiTools: Set<string>;
  /** Searches the free text as it is read, and keeps none of it. */
  readonly mentions: MentionSearch;
  /** What the AIGC labels of each container say, each once. */
  readonly aigcLabels: Map<Container, Set<AigcLabel>>;
  /** Candidates for a Remote manifest reference, in document order. */
  readonly provenance: string[];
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

    const findings: Findings = {
      signals: [],
      software: [],
      dates: [],
      iptcAiFields: new Set(),
      aiTools: new Set(),
      mentions: new MentionSearch(),
      aigcLabels: new Map(),
      provenance: [],
    };

    // Each payload is parsed on its own, so that a damaged one spoils only itself.
    const parse = <Payload, Facts>(parser: (payload: Payload) => Facts, payload: Payload): Facts | null => {
      try {
        return parser(payload);
      } catch (error) {
        damage ??= reasonOf(error);
        return null;
      }
    };

    const { mentions } = findings;
    for (const { container, field } of payloads.skippedTexts) mentions.skip(container, field);
    for (const { container, field, text } of payloads.freeTexts) mentions.read(container, field, text);
    payloads.freeTexts.length = 0; // Searched: no text is held longer than needed.

    const properties = readPngProperties(payloads.pngProperties, mentions);
    payloads.pngProperties.length = 0;

    // The order decides which software is the tool and which date comes first:
    // C2PA, XMP, EXIF, IPTC, PNG text, PNG properties.
    const [store, another] = payloads.c2pa;
    // Of several stores none counts (C2PA 14.5.2.1).
    if (another) damage ??= 'several_c2pa_stores';
    const c2pa = store && !another ? parse(parseC2pa, store) : null;
    if (c2pa) findings.signals.push(...c2pa.signals);
    for (const value of c2pa?.software ?? []) findings.software.push({ value, container: 'c2pa' });

    const { extendedXmp } = payloads;
    // Parsed here and not in the loop: many packets could name it.
    const extension = extendedXmp && parse(parseXmp, extendedXmp.packet);
    for (const packet of payloads.xmp) {
      const facts = parse(parseXmp, packet);
      if (!facts) continue;
      addXmp(facts, findings);
      if (extension && facts.extendedGuids[0] === extendedXmp?.guid) addXmp(extension, findings);
    }
    for (const value of properties.digitalSourceTypes) {
      findings.signals.push(createSignal('digital_source_type', value, 'png_property', 'medium'));
    }
    addIptcAiFields(findings.iptcAiFields, 'xmp', findings);
    addIptcAiFields(properties.iptcAiFields, 'png_property', findings);
    addAiSystems(properties.aiSystems, findings);

    addAigcLabels(payloads.aigcLabels, 'png_text', findings);

    for (const keyword of payloads.parametersKeywords) {
      findings.signals.push(createSignal('generation_parameters', keyword, 'png_text', 'medium'));
    }

    for (const block of payloads.exif) {
      const facts = parse((tiff: Uint8Array) => parseExif(tiff, mentions), block);
      if (facts?.software) findings.software.push({ value: facts.software, container: 'exif' });
      if (facts?.dateTimeOriginal) findings.dates.push(facts.dateTimeOriginal);
      if (facts?.aigcLabel) addAigcLabels([facts.aigcLabel], 'exif', findings);
      for (const field of facts?.generationParameters ?? []) {
        findings.signals.push(createSignal('generation_parameters', field, 'exif', 'medium'));
      }
    }

    // All the blocks at once: what is counted in them is counted over the whole file.
    const iptc = parse(parseIim, payloads.iptc);
    for (const value of iptc?.programs ?? []) findings.software.push({ value, container: 'iptc' });
    for (const { field, text } of iptc?.freeTexts ?? []) mentions.read('iptc', field, text);
    damage ??= iptc?.damage?.reason ?? null;

    for (const text of payloads.pngSoftware) {
      findings.software.push({ ...decodeField(text), container: 'png_text' });
    }
    for (const field of properties.software) findings.software.push({ ...field, container: 'png_property' });

    // NovelAI writes under general keywords: its Comment counts only beside its Software.
    const isFromNovelAi = findings.software.some(({ value, container }) => container === 'png_text' && value === 'NovelAI');
    if (payloads.hasNovelAiComment && isFromNovelAi) {
      findings.signals.push(createSignal('generation_parameters', 'Comment', 'png_text', 'medium'));
    }

    for (const [container, labels] of findings.aigcLabels) {
      for (const label of labels) {
        const confidence = label === 'generated' ? 'medium' : 'low';
        findings.signals.push(createSignal('aigc_label', label, container, confidence));
      }
    }

    addKnownGenerators(findings);

    findings.signals.push(...mentions.signals);
    for (const name of mentions.names) findings.aiTools.add(toolNamed(name));

    // Last: information only.
    for (const algorithm of c2pa?.watermarks ?? []) {
      findings.signals.push(createSignal('declared_watermark', algorithm, 'c2pa', 'low'));
    }

    return conclude(findings, damage, payloads.hasC2pa ? (c2pa?.isReadable ?? false) : null);
  } catch (error) {
    return failed(error instanceof Damage ? error.reason : 'unexpected');
  }
}

/** The reason of a Damage. Any other error is a defect of ours, and fails the whole file. */
function reasonOf(error: unknown): ErrorReason {
  if (error instanceof Damage) return error.reason;
  throw error;
}

function addXmp(facts: XmpFacts, findings: Findings): void {
  for (const value of facts.digitalSourceTypes) {
    findings.signals.push(createSignal('digital_source_type', value, 'xmp', 'high'));
  }
  for (const value of facts.software) findings.software.push({ value, container: 'xmp' });
  findings.dates.push(...facts.createDates.slice(0, 1));
  for (const field of facts.iptcAiFields) findings.iptcAiFields.add(field);
  addAiSystems(facts.aiSystems, findings);
  findings.provenance.push(...facts.provenance);
  addAigcLabels(facts.aigcLabels, 'xmp', findings);
  for (const [field, texts] of Object.entries(facts.freeTexts)) {
    for (const text of texts) findings.mentions.read('xmp', field, new TextEncoder().encode(text));
  }
}

/** Adds a Signal for each IPTC AI field filled in, with its name only. */
function addIptcAiFields(fields: ReadonlySet<string>, container: Container, { signals }: Findings): void {
  for (const field of fields) {
    const kind = IPTC_AI_CLAIMS.includes(field) ? 'iptc_ai_field' : 'iptc_ai_information';
    signals.push(createSignal(kind, field, container, 'low'));
  }
}

/** Adds the AI tools named in values of AI System Used. One may list several systems, so every name in it counts. */
function addAiSystems(systems: readonly string[], { aiTools }: Findings): void {
  for (const system of systems) {
    for (const entry of findKnownGenerators(system)) aiTools.add(toolNamed(entry));
  }
}

function addAigcLabels(labels: readonly AigcLabel[], container: Container, { aigcLabels }: Findings): void {
  const said = aigcLabels.get(container) ?? new Set();
  for (const label of labels) said.add(label);
  aigcLabels.set(container, said);
}

/** Adds a Signal for each distinct software value that names a known generator, and the one AI tool it names. */
function addKnownGenerators({ software, signals, aiTools }: Findings): void {
  const seen = new Set<string>();
  const tools = new Map<string, string | undefined>();
  for (const { value, container, key = value } of software) {
    // Remembered by what is searched, at most: a repeated value is not matched again.
    const start = value.slice(0, MAX_SEARCHED_LENGTH);
    if (!tools.has(start)) tools.set(start, mostSpecificTool(findKnownGenerators(start)));
    const tool = tools.get(start);
    // Looked up last: comparing long values that name nothing would only take time.
    if (tool === undefined || seen.has(`${container} ${key}`)) continue;
    seen.add(`${container} ${key}`);
    signals.push(createSignal('known_generator', value, container, 'low'));
    aiTools.add(tool);
  }
}

/**
 * The result of what was found. After damage an AI Signal from an intact
 * container still stands, as a partial read; without one the file cannot be
 * called read, so the status is `error` and never `no_marker`.
 * `isStoreReadable` is null when no C2PA manifest store is embedded.
 */
function conclude(
  findings: Findings,
  damage: ErrorReason | null,
  isStoreReadable: boolean | null,
): DetectionResult {
  const { signals, software, dates, provenance, aiTools, mentions } = findings;
  const { status } = deriveVerdict(signals, 'unsigned');
  const isFailure = damage !== null && status === 'no_marker';

  const c2pa = c2paProvenance(provenance, isStoreReadable);

  return result({
    status: isFailure ? 'error' : status,
    signals,
    // A blank one, as a PNG `Software` text can be, never hides a later one.
    tool: cutUtf8(software.find(({ value }) => value !== '')?.value ?? '', MAX_TOOL_LENGTH) || null,
    ai_tools: [...aiTools].sort(),
    creation_date: firstCreationDate(dates),
    skipped_text: mentions.skipped,
    // The core checks no signature.
    ...(c2pa && { c2pa, signature_state: 'not_verified' }),
    error: damage === null ? null : isFailure ? 'failed' : 'partial_read',
    error_reason: damage,
  });
}

/** An embedded store wins over a Remote manifest reference, also when it cannot be read (plugin ADR 0010). */
function c2paProvenance(candidates: readonly string[], isStoreReadable: boolean | null): C2paProvenance | null {
  if (isStoreReadable !== null) return { presence: 'embedded', readable: isStoreReadable, remote_manifest_uri: null };

  const uri = candidates.find(isRemoteManifestUri);
  return uri === undefined ? null : { presence: 'remote_reference', readable: true, remote_manifest_uri: uri };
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
    detector_version: DETECTOR_VERSION,
    rules_version: RULES_VERSION,
    ...found,
  };
}
