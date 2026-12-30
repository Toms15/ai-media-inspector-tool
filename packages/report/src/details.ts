import { aiSourceType, type DetectionResult, type Signal, type SignalKind } from '@imprinta/core';
import { printable } from './printable.ts';
import { c2paDeclaration, decidingVerdict, iptcDeclaration, isReadInFull } from './provenance.ts';
import { groupSignals, type InformationReason } from './signal-groups.ts';
import type { SignatureCheck } from './signature-check.ts';
import { errorText, type Texts } from './texts.ts';

/*
 * Why an image has its status, in words: what the command and the page show of
 * one image (plugin ADR 0017). Text of the file is untrusted: it has gone
 * through `printable`, and is never inside a sentence of ours.
 */

/** A fact about the image. */
export interface DetailRow {
  readonly label: string;
  readonly text: string;
  /**
   * Whose `text` is. That of the file is shown so that nobody takes it for ours.
   * An `address` is the file's too, but has no spaces and 255 characters at
   * most: it stays whole, so that it can be copied.
   */
  readonly source: 'tool' | 'file' | 'address';
  /** What explains `text`, each a paragraph. */
  readonly explanations: readonly string[];
}

export interface SignalDetails {
  readonly kind: string;
  /** What this kind of Signal is, only the first time the kind comes up. */
  readonly meaning: string | null;
  readonly rows: readonly DetailRow[];
}

export interface ImageDetails {
  readonly rows: readonly DetailRow[];
  /** The Signals by their part in the status, without the groups that are empty. */
  readonly groups: readonly { readonly title: string; readonly signals: readonly SignalDetails[] }[];
}

/** `check` is null when no Signature verifier was asked, as in the page. */
export function imageDetails(texts: Texts, result: DetectionResult, check: SignatureCheck | null = null): ImageDetails {
  return { rows: factRows(texts, result, check), groups: signalGroups(texts, result) };
}

function factRows(texts: Texts, result: DetectionResult, check: SignatureCheck | null): DetailRow[] {
  const { labels, statusMeanings, explanations } = texts.details;
  const { status, c2pa, signature_state: signature, skipped_text: skipped } = result;
  const verdict = decidingVerdict(result);
  const confidence = verdict?.confidence;
  // No Signal asks for this review: the signature alone does.
  const isForSignature = status === 'review' && verdict?.signal === null;
  const iptcSays = iptcDeclaration(result);
  const c2paSays = c2paDeclaration(result);
  const unreadable = c2paSays === 'declares_ai' ? explanations.partlyRead : explanations.unreadable;
  const isStoreRead = c2pa.presence === 'embedded' && c2paSays !== 'unreadable';

  return [
    row(labels.status, texts.statuses[status], errorText(texts, result), isForSignature ? texts.signatureCheck.reviewMeaning : statusMeanings[status]),
    ...(confidence ? [row(labels.confidence, texts.confidences[confidence])] : []),
    // In a file read in full, what is not known is a Digital Source Type, or an XMP packet, that was skipped: the row of the skipped metadata names it.
    row(labels.iptc, iptcSays === 'unknown' && isReadInFull(result) ? texts.provenance.notKnown : texts.declarations[iptcSays]),
    row(
      labels.c2pa,
      texts.declarations[c2paSays],
      c2pa.presence === 'remote_reference' ? explanations.remote : c2pa.readable ? null : unreadable,
    ),
    ...(c2pa.presence === 'remote_reference' ? [{ ...fileRow(labels.remoteAddress, c2pa.remote_manifest_uri), source: 'address' as const }] : []),
    row(
      labels.signature,
      c2paSays === 'unknown' ? texts.provenance.notKnown : texts.signatures[signature],
      check !== null ? texts.signatureCheck.explanations[check] : isStoreRead && signature === 'not_verified' ? explanations.notVerified : null,
      result.ingredient_failure ? texts.signatureCheck.ingredient : null,
    ),
    ...(result.tool === null ? [] : [fileRow(labels.software, result.tool)]),
    ...(result.ai_tools.length === 0 ? [] : [row(labels.aiTools, result.ai_tools.join(', '), explanations.aiTools)]),
    ...(skipped.length === 0
      ? []
      : [
          fileRow(
            labels.skippedText,
            skipped.map(({ container, field }) => `${field} (${texts.containers[container]})`).join(', '),
            explanations.skippedText,
          ),
        ]),
  ];
}

function signalGroups(texts: Texts, result: DetectionResult): ImageDetails['groups'] {
  const { groups, reasons, signalMeanings, labels } = texts.details;
  const { deciding, traces, isConfirmed, information } = groupSignals(result);
  const explained = new Set<SignalKind>();

  const reasonText = (reason: InformationReason) =>
    reason === 'conflict' ? reasons.conflict(texts.statuses[result.status]) : reasons[reason];
  const signalDetails = (signal: Signal, reason?: InformationReason): SignalDetails => {
    const sourceType = signal.kind === 'digital_source_type' ? aiSourceType(signal.value) : null;
    const meaning = explained.has(signal.kind) ? null : signalMeanings[signal.kind];
    explained.add(signal.kind);
    return {
      kind: texts.signalKinds[signal.kind],
      meaning,
      rows: [
        valueRow(texts, signal),
        ...(sourceType ? [row(labels.means, texts.details.sourceTypes[sourceType])] : []),
        row(labels.where, `${texts.containers[signal.container]} · ${texts.scopes[signal.scope]}`),
        ...(reason ? [row(labels.note, reasonText(reason))] : []),
      ],
    };
  };

  return [
    { title: groups.deciding, signals: deciding ? [signalDetails(deciding)] : [] },
    { title: isConfirmed ? groups.confirmations : groups.traces, signals: traces.map((signal) => signalDetails(signal)) },
    { title: groups.information, signals: information.map(({ signal, reason }) => signalDetails(signal, reason)) },
  ].filter(({ signals }) => signals.length > 0);
}

/** What a Signal found, never a prompt or other free text: the core keeps none. */
function valueRow(texts: Texts, signal: Signal): DetailRow {
  const { labels, values } = texts.details;
  const { kind, value } = signal;
  if (kind === 'aigc_label') return row(labels.value, value === 'generated' ? values.aigcGenerated : values.aigcUncertain);
  if (kind === 'declared_watermark' && value === '') return row(labels.value, values.unnamedWatermark);
  // The core's own word for a disclosure without details.
  if (kind === 'ai_disclosure' && value === 'present') return row(labels.value, values.disclosureWithoutDetails);
  if (value.trim() === '') return row(labels.value, values.blank);
  return fileRow(labels.value, kind === 'ai_mention' ? `${signal.field}: ${value}` : value);
}

function row(label: string, text: string, ...explanations: (string | null)[]): DetailRow {
  return { label, text, source: 'tool', explanations: explanations.filter((explanation) => explanation !== null) };
}

function fileRow(label: string, text: string, ...explanations: string[]): DetailRow {
  return { label, text: printable(text), source: 'file', explanations };
}
