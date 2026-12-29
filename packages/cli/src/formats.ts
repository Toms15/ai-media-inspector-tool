import { relative } from 'node:path';
import { DETECTOR_VERSION, RULES_VERSION, type DetectionResult } from '@imprinta/core';
import {
  csvHeader,
  csvRow,
  DETECTED_STATUSES,
  errorText,
  imageDetails,
  isC2paOnline,
  needsALook,
  printable,
  PROVENANCE_COMBINATIONS,
  topTools,
  type Counts,
  type DetailRow,
  type Texts,
} from '@imprinta/report';
import type { NotDownloaded } from './download.ts';
import { ownLabel, printablePath } from './terminal.ts';
import { wrap } from './wrap.ts';

/** What a Scan knows once it has ended. */
export interface ScanTotals {
  readonly counts: Counts;
  readonly unreadableFolders: number;
  readonly notDownloaded: number;
  /** The images read from an address, and how many of them have no marker. */
  readonly servedCopies: { readonly images: number; readonly withoutMarker: number };
  readonly isPartial: boolean;
}

/**
 * How a Report is written. Each part is printed as soon as it is known, so that
 * nothing piles up in memory; an empty one prints nothing.
 */
export interface Format {
  readonly start: () => string;
  /** `path` is an address when the image is a Served copy. */
  readonly image: (path: string, result: DetectionResult, isServedCopy: boolean) => string;
  readonly notDownloaded: (address: string, why: NotDownloaded) => string;
  readonly unreadableFolder: (path: string) => string;
  readonly end: (totals: ScanTotals) => string;
  /** What only a person needs to know, for stderr: it has no place in a file that a program reads. */
  readonly warnings: (totals: ScanTotals) => readonly string[];
}

/**
 * The Report for a person: the images that need a look and those whose Content
 * Credentials are only online, or all of them, then the counts.
 */
export function textFormat(texts: Texts, all: boolean, hasAddresses: boolean): Format {
  // Files and folders alone keep the width they had before addresses.
  const labels = [...Object.values(texts.statuses), texts.folderNotRead, ...(hasAddresses ? [texts.addresses.notDownloaded] : [])];
  const labelWidth = Math.max(...labels.map((label) => label.length));
  const row = (label: string, path: string) => `${ownLabel(label, labelWidth)}  ${printablePath(path)}\n`;

  return {
    start: () => '',
    image: (path, result) => {
      const isOnline = isC2paOnline(result);
      if (!all && !isOnline && !needsALook(result.status)) return '';
      const notes = [errorText(texts, result), isOnline ? texts.provenanceCounts.onlineFile : null];
      // Indented by more than the blanks a file name keeps, so that none can pass for them.
      const lines = notes.filter((note) => note !== null).map((note) => `${' '.repeat(labelWidth)}  ${note}\n`);
      return row(texts.statuses[result.status], path) + lines.join('');
    },
    notDownloaded: (address, why) => notDownloadedRow(texts, address, why, labelWidth),
    unreadableFolder: (path) => row(texts.folderNotRead, path),
    end: (totals) => summary(texts, totals),
    warnings: () => [],
  };
}

/**
 * The Report on the one file, or address, a person named: why it has its status.
 * A file that is not an image leaves the counts, all at 0.
 */
export function detailsFormat(texts: Texts): Format {
  let isDone = false;

  return {
    start: () => '',
    image: (path, result, isServedCopy) => {
      isDone = true;
      const { rows, groups } = imageDetails(isServedCopy ? ofServedCopy(texts) : texts, result);
      const facts: DetailRow[] = [
        // The address is the one the person wrote: whole, so that it can be copied.
        isServedCopy
          ? { label: texts.addresses.label, text: printable(path), source: 'address', explanations: [] }
          : { label: texts.details.labels.file, text: printable(path), source: 'file', explanations: [] },
        ...rows,
      ];
      const signalWidth = labelWidth(groups.flatMap(({ signals }) => signals.flatMap(({ rows }) => rows)));
      const sections = [
        table(facts, labelWidth(facts)),
        ...groups.map(({ title, signals }) => [
          ...wrap(title),
          ...signals.flatMap(({ kind, meaning, rows }) => [
            ...wrap(kind, '  '),
            ...(meaning === null ? [] : wrap(meaning, '    ')),
            ...table(rows, signalWidth, '    '),
          ]),
        ]),
        ...(isServedCopy ? [wrap(servedCopyNote(texts, result.status === 'no_marker'))] : []),
        [texts.rulesVersion(result.rules_version)],
      ];
      return `${sections.map((lines) => lines.join('\n')).join('\n\n')}\n`;
    },
    notDownloaded: (address, why) => {
      isDone = true;
      return notDownloadedRow(texts, address, why, texts.addresses.notDownloaded.length);
    },
    unreadableFolder: () => '',
    end: (totals) => (isDone ? '' : summary(texts, totals)),
    warnings: () => [],
  };
}

/** The texts for the details of a Served copy. The command has used the network, but not to read what a file only points to. */
function ofServedCopy(texts: Texts): Texts {
  const explanations = { ...texts.details.explanations, remote: texts.addresses.remote };
  return { ...texts, details: { ...texts.details, explanations } };
}

function servedCopyNote({ addresses }: Texts, hasNoMarker: boolean): string {
  return hasNoMarker ? `${addresses.servedCopy} ${addresses.servedCopyNoMarker}` : addresses.servedCopy;
}

/** An address and, indented so that nothing else can pass for it, why its image was not downloaded. */
function notDownloadedRow(texts: Texts, address: string, why: NotDownloaded, labelWidth: number): string {
  const lines = wrap(notDownloadedReason(texts, why), ' '.repeat(labelWidth + 2));
  return `${[`${ownLabel(texts.addresses.notDownloaded, labelWidth)}  ${printablePath(address)}`, ...lines].join('\n')}\n`;
}

function notDownloadedReason({ addresses }: Texts, { reason, httpStatus }: NotDownloaded): string {
  return addresses.reasons[reason] + (httpStatus === null ? '' : ` ${addresses.httpStatus(httpStatus)}`);
}

function labelWidth(rows: readonly DetailRow[]): number {
  return Math.max(...rows.map(({ label }) => label.length));
}

/**
 * Rows of a label and its text, which has a column of its own. Text of the file
 * that takes more lines goes on two columns further in, where no line of ours starts.
 */
function table(rows: readonly DetailRow[], width: number, indent = ''): string[] {
  const column = ' '.repeat(indent.length + width + 2);
  return rows.flatMap(({ label, text, source, explanations }) => {
    const lines = source === 'address' ? [column + text] : wrap(text, column, source === 'file' ? `${column}  ` : column);
    const [first = '', ...rest] = lines;
    return [
      indent + label.padEnd(width + 2) + first.slice(column.length),
      ...rest,
      ...explanations.flatMap((explanation) => wrap(explanation, column)),
    ];
  });
}

/** What closes the Report, after the list of files. */
function summary(texts: Texts, { counts, unreadableFolders, notDownloaded, servedCopies, isPartial }: ScanTotals): string {
  const { statuses, provenance, c2paOnline } = counts;
  const { provenanceCounts, toolCounts } = texts;
  const total = DETECTED_STATUSES.reduce((sum, status) => sum + statuses[status], 0);
  const tools = topTools(counts);

  return [
    '',
    ...(isPartial ? [texts.partialReport, ''] : []),
    texts.imagesByStatus,
    ...countTable(texts, [
      ...DETECTED_STATUSES.map((status) => [texts.statuses[status], statuses[status]] as const),
      [texts.total, total],
    ]),
    '',
    ...(total === 0
      ? [texts.noImages]
      : [
          provenanceCounts.title,
          ...countTable(
            texts,
            PROVENANCE_COMBINATIONS.map((name) => [provenanceCounts.combinations[name], provenance[name]] as const),
          ),
          ...wrap(provenanceCounts.meaning),
          ...(c2paOnline > 0 ? wrap(provenanceCounts.online(texts.number(c2paOnline))) : []),
          '',
          toolCounts.title,
          ...countTable(texts, tools),
          ...wrap(tools.length > 0 ? toolCounts.meaning : toolCounts.none),
          '',
        ]),
    ...(unreadableFolders > 0 ? [`${texts.foldersNotRead}: ${texts.number(unreadableFolders)}`] : []),
    ...(notDownloaded > 0 ? [`${texts.addresses.notDownloadedCount}: ${texts.number(notDownloaded)}`] : []),
    ...(servedCopies.images > 0 ? wrap(servedCopyNote(texts, servedCopies.withoutMarker > 0)) : []),
    texts.noMarkerWarning,
    texts.rulesVersion(RULES_VERSION),
    '',
  ].join('\n');
}

/** Lines of a name and its number of images. */
function countTable(texts: Texts, counts: readonly (readonly [label: string, images: number])[]): string[] {
  const rows = counts.map(([label, images]) => [label, texts.number(images)] as const);
  const labelWidth = Math.max(...rows.map(([label]) => label.length));
  const numberWidth = Math.max(...rows.map(([, number]) => number.length));
  return rows.map(([label, number]) => `  ${label.padEnd(labelWidth)}  ${number.padStart(numberWidth)}`);
}

/**
 * The Report for a script: one JSON object, with each file on a line of its own
 * in the corpus result format. It is valid JSON after Ctrl-C too.
 */
export function jsonFormat(texts: Texts): Format {
  const unreadableFolders: string[] = [];
  const notDownloaded: (NotDownloaded & { readonly address: string })[] = [];
  let separator = '\n';

  return {
    start: () =>
      `{\n"detector_version": ${json(DETECTOR_VERSION)},\n"rules_version": ${json(RULES_VERSION)},\n"files": [`,
    image: (path, result) => {
      // The versions are the same for every file, and the reason is not in the corpus result format.
      const { status, error_reason, detector_version, rules_version, ...rest } = result;
      const entry = separator + json({ path, page: null, status, ...rest });
      separator = ',\n';
      return entry;
    },
    notDownloaded: (address, why) => {
      notDownloaded.push({ ...why, address });
      return '';
    },
    unreadableFolder: (path) => {
      unreadableFolders.push(path);
      return '';
    },
    end: ({ isPartial }) => {
      const images = notDownloaded.map(({ address, reason, httpStatus }) => ({ path: address, page: null, reason, http_status: httpStatus }));
      return `\n],\n"unreadable_folders": ${json(unreadableFolders)},\n"images_not_downloaded": ${json(images)},\n"partial": ${json(isPartial)}\n}\n`;
    },
    warnings: ({ isPartial }) => warnings(texts, unreadableFolders, notDownloaded, isPartial),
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

/** The Report for a spreadsheet: one line per file, by its path from the current folder, or per image downloaded, by its address. */
export function csvFormat(texts: Texts): Format {
  const unreadableFolders: string[] = [];
  const notDownloaded: (NotDownloaded & { readonly address: string })[] = [];
  // A file gets the names as they are, a terminal must not obey them.
  const shown = process.stdout.isTTY ? printablePath : (path: string) => path;

  return {
    start: () => csvHeader(texts),
    image: (path, result, isServedCopy) => csvRow(texts, shown(isServedCopy ? path : relative('', path)), result),
    notDownloaded: (address, why) => {
      notDownloaded.push({ ...why, address });
      return '';
    },
    unreadableFolder: (path) => {
      unreadableFolders.push(path);
      return '';
    },
    end: () => '',
    warnings: ({ isPartial }) => warnings(texts, unreadableFolders, notDownloaded, isPartial),
  };
}

function warnings(
  texts: Texts,
  unreadableFolders: readonly string[],
  notDownloaded: readonly (NotDownloaded & { readonly address: string })[],
  isPartial: boolean,
): string[] {
  return [
    ...unreadableFolders.map((path) => `${texts.folderNotRead}: ${printablePath(path)}`),
    ...notDownloaded.map((why) => `${texts.addresses.notDownloaded}: ${printablePath(why.address)}\n  ${notDownloadedReason(texts, why)}`),
    ...(isPartial ? [texts.partialReport] : []),
  ];
}
