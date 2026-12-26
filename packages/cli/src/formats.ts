import { relative } from 'node:path';
import { DETECTOR_VERSION, RULES_VERSION, type DetectionResult } from '@ai-media-inspector/core';
import {
  csvHeader,
  csvRow,
  DETECTED_STATUSES,
  errorText,
  needsALook,
  printable,
  type StatusCounts,
  type Texts,
} from '@ai-media-inspector/report';

/** What a Scan knows once it has ended. */
export interface ScanTotals {
  readonly counts: StatusCounts;
  readonly unreadableFolders: number;
  readonly isPartial: boolean;
}

/**
 * How a Report is written. Each part is printed as soon as it is known, so that
 * nothing piles up in memory; an empty one prints nothing.
 */
export interface Format {
  readonly start: () => string;
  readonly image: (path: string, result: DetectionResult) => string;
  readonly unreadableFolder: (path: string) => string;
  readonly end: (totals: ScanTotals) => string;
  /** What only a person needs to know, for stderr: it has no place in a file that a program reads. */
  readonly warnings: (totals: ScanTotals) => readonly string[];
}

/** The Report for a person: the images that need a look, or all of them, then the counts. */
export function textFormat(texts: Texts, all: boolean): Format {
  const labels = [...Object.values(texts.statuses), texts.folderNotRead];
  const labelWidth = Math.max(...labels.map((label) => label.length));
  const row = (label: string, path: string) => `${label.padEnd(labelWidth)}  ${printable(path)}\n`;

  return {
    start: () => '',
    image: (path, result) => {
      if (!all && !needsALook(result.status)) return '';
      const problem = errorText(texts, result);
      // Indented, so that no file name can pass for it: every file starts its own line.
      return row(texts.statuses[result.status], path) + (problem === null ? '' : `${' '.repeat(labelWidth)}  ${problem}\n`);
    },
    unreadableFolder: (path) => row(texts.folderNotRead, path),
    end: (totals) => summary(texts, totals),
    warnings: () => [],
  };
}

/** What closes the Report, after the list of files. */
function summary(texts: Texts, { counts, unreadableFolders, isPartial }: ScanTotals): string {
  const total = DETECTED_STATUSES.reduce((sum, status) => sum + counts[status], 0);
  const rows: [string, string][] = [
    ...DETECTED_STATUSES.map((status): [string, string] => [texts.statuses[status], texts.number(counts[status])]),
    [texts.total, texts.number(total)],
  ];
  const labelWidth = Math.max(...rows.map(([label]) => label.length));
  const numberWidth = Math.max(...rows.map(([, number]) => number.length));

  return [
    '',
    ...(isPartial ? [texts.partialReport, ''] : []),
    texts.imagesByStatus,
    ...rows.map(([label, number]) => `  ${label.padEnd(labelWidth)}  ${number.padStart(numberWidth)}`),
    '',
    ...(total === 0 ? [texts.noImages] : []),
    ...(unreadableFolders > 0 ? [`${texts.foldersNotRead}: ${texts.number(unreadableFolders)}`] : []),
    texts.noMarkerWarning,
    texts.rulesVersion(RULES_VERSION),
    '',
  ].join('\n');
}

/**
 * The Report for a script: one JSON object, with each file on a line of its own
 * in the corpus result format. It is valid JSON after Ctrl-C too.
 */
export function jsonFormat(texts: Texts): Format {
  const unreadableFolders: string[] = [];
  let separator = '\n';

  return {
    start: () =>
      `{\n"detector_version": ${json(DETECTOR_VERSION)},\n"rules_version": ${json(RULES_VERSION)},\n"files": [`,
    image: (path, result) => {
      // The versions are the same for every file, and the reason is not in the corpus result format.
      const { status, error_reason, detector_version, rules_version, ...rest } = result;
      const entry = separator + json({ path, status, ...rest });
      separator = ',\n';
      return entry;
    },
    unreadableFolder: (path) => {
      unreadableFolders.push(path);
      return '';
    },
    end: ({ isPartial }) =>
      `\n],\n"unreadable_folders": ${json(unreadableFolders)},\n"partial": ${json(isPartial)}\n}\n`,
    warnings: ({ isPartial }) => warnings(texts, unreadableFolders, isPartial),
  };
}

/**
 * `value` as JSON on one line. JSON.stringify leaves raw the control characters
 * from U+007F and those that reorder text, which a terminal would obey: escaped,
 * the value is the same.
 */
function json(value: unknown): string {
  return JSON.stringify(value).replace(
    /[\u007F-\u009F\p{Zl}\p{Zp}\p{Bidi_Control}]/gu,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/** The Report for a spreadsheet: one line per file, by its path from the current folder. */
export function csvFormat(texts: Texts): Format {
  const unreadableFolders: string[] = [];
  // A file gets the names as they are, a terminal must not obey them.
  const shown = process.stdout.isTTY ? printable : (path: string) => path;

  return {
    start: () => csvHeader(texts),
    image: (path, result) => csvRow(texts, shown(relative('', path)), result),
    unreadableFolder: (path) => {
      unreadableFolders.push(path);
      return '';
    },
    end: () => '',
    warnings: ({ isPartial }) => warnings(texts, unreadableFolders, isPartial),
  };
}

function warnings(texts: Texts, unreadableFolders: readonly string[], isPartial: boolean): string[] {
  return [
    ...unreadableFolders.map((path) => `${texts.folderNotRead}: ${printable(path)}`),
    ...(isPartial ? [texts.partialReport] : []),
  ];
}
