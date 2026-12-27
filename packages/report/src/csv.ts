import type { DetectionResult } from '@ai-media-inspector/core';
import { decidingVerdict, iptcDeclaration, isReadInFull } from './provenance.ts';
import { errorText, type CsvColumns, type Texts } from './texts.ts';

/*
 * The CSV of a Report, with the columns, words and escaping of the plugin's own
 * export (plugin ADRs 0013 and 0017). It holds no text of the file: no value of
 * a Signal, no software name and no address of a remote manifest.
 */

/** Tells a spreadsheet that the file is UTF-8. */
const BYTE_ORDER_MARK = '\uFEFF';

/**
 * A cell a spreadsheet could run as a formula, also after the white space, zero
 * width characters and NULs that it may trim on import. The last four signs are
 * the full-width `=`, `+`, `-` and `@`, a formula in some locales, such as Japanese.
 */
const FORMULA = /^(?:[\t\r\n]|[\s\0\u0085\u180E\u200B\uFEFF]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20])/;

/** The start of the CSV: its byte order mark and the names of its columns. */
export function csvHeader(texts: Texts): string {
  return BYTE_ORDER_MARK + line(texts.csvColumns);
}

/** The line of one file. */
export function csvRow(texts: Texts, path: string, result: DetectionResult): string {
  const { c2pa, ai_tools: tools, skipped_text: skipped } = result;
  const { noneFound, notKnown, iptcPresent, c2paUnreadable, c2pa: c2paPresent } = texts.provenance;
  const isFull = isReadInFull(result);
  const absent = isFull ? noneFound : notKnown;
  const iptc = iptcDeclaration(result);
  const isC2paKnown = isFull || c2pa.presence !== 'none';
  // A tool can also be named in a text that was skipped, or in the manifest.
  const isToolKnown = isFull && skipped.length === 0 && c2pa.readable;
  const verdict = decidingVerdict(result);
  const signal = verdict?.signal;

  return line([
    path,
    texts.statuses[result.status],
    result.status,
    errorText(texts, result) ?? '',
    iptc === 'absent' ? noneFound : iptc === 'unknown' ? notKnown : iptcPresent,
    c2pa.presence === 'none' ? absent : c2pa.readable ? c2paPresent[c2pa.presence] : c2paUnreadable,
    isC2paKnown ? texts.signatures[result.signature_state] : notKnown,
    tools.length > 0 ? tools.join(', ') : isToolKnown ? noneFound : notKnown,
    // Where it is, never its value, which can be text of the file.
    signal ? [texts.signalKinds[signal.kind], texts.containers[signal.container], texts.scopes[signal.scope]].join(' · ') : '',
    verdict?.confidence ? texts.confidences[verdict.confidence] : '',
    result.rules_version,
  ]);
}

function line(cells: CsvColumns): string {
  return `${cells.map(cell).join(',')}\r\n`;
}

function cell(text: string): string {
  return `"${FORMULA.test(text) ? "'" : ''}${text.replaceAll('"', '""')}"`;
}
