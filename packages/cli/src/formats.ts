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
  type SignatureCheck,
  type SignatureCounts,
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
  readonly pagesRead: number;
  readonly pagesNotRead: number;
  /** The images read from an address, and how many of them have no marker. */
  readonly servedCopies: { readonly images: number; readonly withoutMarker: number };
  /** All at 0 when no signature was to be checked. */
  readonly signatures: SignatureCounts;
  readonly isPartial: boolean;
}

/** What was found in a web page, before its images are downloaded. */
export interface PageFound {
  /** Those with an address, each counted once. */
  readonly images: number;
  /** How many of them are already in the Report, and do not come again. */
  readonly repeated: number;
  readonly hasMore: boolean;
  readonly embedded: number;
  readonly unusable: number;
}

/**
 * How a Report is written. Each part is printed as soon as it is known, so that
 * nothing piles up in memory; an empty one prints nothing.
 */
export interface Format {
  readonly start: () => string;
  /** `check` is null when there was no signature to check, or nobody asked. */
  readonly file: (path: string, result: DetectionResult, check: SignatureCheck | null) => string;
  /** An image read from an address. `page` is the address of the web page it is in, null when the person named the image. */
  readonly servedCopy: (address: string, page: string | null, result: DetectionResult, check: SignatureCheck | null) => string;
  readonly notDownloaded: (address: string, page: string | null, why: NotDownloaded) => string;
  /** A web page. Its images come right after. */
  readonly page: (address: string, found: PageFound) => string;
  readonly pageNotRead: (address: string, why: NotDownloaded) => string;
  readonly unreadableFolder: (path: string) => string;
  readonly end: (totals: ScanTotals) => string;
  /** What only a person needs to know, for stderr: it has no place in a file that a program reads. */
  readonly warnings: (totals: ScanTotals) => readonly string[];
  /** Said while an image of a page is downloaded. */
  readonly progress: (image: number, images: number) => string;
}

/**
 * The Report for a person: the images that need a look and those whose Content
 * Credentials are only online or did not pass a check, or all of them, then the
 * counts. `verifier` is the version of c2patool, null when it is not used.
 */
export function textFormat(texts: Texts, all: boolean, hasAddresses: boolean, verifier: string | null): Format {
  // Files and folders alone keep the width they had before addresses.
  const { addresses, pages } = texts;
  const labels = [...Object.values(texts.statuses), texts.folderNotRead, ...(hasAddresses ? [addresses.notDownloaded, pages.label, pages.notRead] : [])];
  const labelWidth = Math.max(...labels.map((label) => label.length));
  const row = (label: string, path: string) => `${ownLabel(label, labelWidth)}  ${printablePath(path)}\n`;
  const image = (path: string, result: DetectionResult, check: SignatureCheck | null, indent = '') => {
    const isOnline = isC2paOnline(result);
    const signatureNote = signatureNoteOf(texts, result, check);
    if (!all && !isOnline && signatureNote === null && !needsALook(result.status)) return '';
    const notes = [errorText(texts, result), isOnline ? texts.provenanceCounts.onlineFile : null];
    // Indented by more than the blanks a file name keeps, so that none can pass for them.
    const lines = notes.filter((note) => note !== null).map((note) => `${indent}${' '.repeat(labelWidth)}  ${note}\n`);
    if (signatureNote !== null) lines.push(...wrap(signatureNote, `${indent}${' '.repeat(labelWidth)}  `).map((line) => `${line}\n`));
    return indent + row(texts.statuses[result.status], path) + lines.join('');
  };

  return {
    start: () => '',
    file: (path, result, check) => image(path, result, check),
    servedCopy: (address, page, result, check) => image(address, result, check, indentIn(page)),
    notDownloaded: (address, page, why) => failureRow(addresses.notDownloaded, address, notDownloadedReason(texts, why), labelWidth, indentIn(page)),
    page: (address, found) => {
      const lines = [`${pages.images}: ${texts.number(found.images)}`, ...pageNotes(texts, found)];
      return row(pages.label, address) + lines.flatMap((line) => wrap(line, ' '.repeat(labelWidth + 2))).join('\n') + '\n';
    },
    pageNotRead: (address, why) => failureRow(pages.notRead, address, pageNotReadReason(texts, why), labelWidth),
    unreadableFolder: (path) => row(texts.folderNotRead, path),
    end: (totals) => summary(texts, totals, verifier),
    warnings: () => [],
    progress: pages.progress,
  };
}

/** What a person must know of the signature of an image in a list: nothing when it is sound, or was not checked because nobody asked. */
function signatureNoteOf({ signatureCheck }: Texts, { ingredient_failure }: DetectionResult, check: SignatureCheck | null): string | null {
  if (check === null || check === 'sound') return ingredient_failure ? signatureCheck.ingredient : null;
  return signatureCheck.notes[check];
}

/** The images of a page stand further in than the page, and than what comes after them. */
function indentIn(page: string | null): string {
  return page === null ? '' : '  ';
}

/** What a person must know of a page besides its images, one sentence each. */
function pageNotes({ pages, number }: Texts, { images, repeated, hasMore, embedded, unusable }: PageFound): string[] {
  return [
    ...(images === 0 ? [pages.noImages] : []),
    ...(hasMore ? [pages.hasMore] : []),
    ...(repeated > 0 ? [`${pages.repeated}: ${number(repeated)}`] : []),
    ...(embedded > 0 ? [`${pages.embedded}: ${number(embedded)}`] : []),
    ...(unusable > 0 ? [`${pages.unusable}: ${number(unusable)}`] : []),
  ];
}

/**
 * The Report on the one file, or address, a person named: why it has its status.
 * A file that is not an image leaves the counts, all at 0.
 */
export function detailsFormat(texts: Texts, verifier: string | null): Format {
  let isDone = false;
  const details = (path: string, result: DetectionResult, check: SignatureCheck | null, isServedCopy: boolean) => {
    isDone = true;
    const { rows, groups } = imageDetails(ofCommand(texts, isServedCopy), result, check);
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
      [
        ...(verifier === null || check === null || check === 'failed' ? [] : wrap(texts.signatureCheck.checkedBy(verifier))),
        texts.rulesVersion(result.rules_version),
      ],
    ];
    return `${sections.map((lines) => lines.join('\n')).join('\n\n')}\n`;
  };
  const failure = (label: string, address: string, reason: string) => {
    isDone = true;
    return failureRow(label, address, reason, label.length);
  };

  return {
    start: () => '',
    file: (path, result, check) => details(path, result, check, false),
    servedCopy: (address, _page, result, check) => details(address, result, check, true),
    notDownloaded: (address, _page, why) => failure(texts.addresses.notDownloaded, address, notDownloadedReason(texts, why)),
    page: () => '',
    pageNotRead: (address, why) => failure(texts.pages.notRead, address, pageNotReadReason(texts, why)),
    unreadableFolder: () => '',
    end: (totals) => (isDone ? '' : summary(texts, totals, verifier)),
    warnings: () => [],
    progress: texts.pages.progress,
  };
}

/**
 * The Report on the one address a person named: the details of an image or, once
 * the site has answered with a web page, the list, even when it holds one image.
 */
export function addressFormat(texts: Texts, all: boolean, verifier: string | null): Format {
  const details = detailsFormat(texts, verifier);
  const list = textFormat(texts, all, true, verifier);
  let format = details;

  return {
    ...details,
    servedCopy: (...image) => format.servedCopy(...image),
    notDownloaded: (...image) => format.notDownloaded(...image),
    page: (...page) => {
      format = list;
      return list.page(...page);
    },
    end: (totals) => format.end(totals),
  };
}

/**
 * The texts for the details of an image, where those shared with the page are not true of the command.
 * It can check the signature. For a Served copy it has used the network, but not to read what a file only points to.
 */
function ofCommand(texts: Texts, isServedCopy: boolean): Texts {
  const { explanations } = texts.details;
  const remote = isServedCopy ? texts.addresses.remote : explanations.remote;
  return { ...texts, details: { ...texts.details, explanations: { ...explanations, remote, notVerified: texts.signatureCheck.notAsked } } };
}

function servedCopyNote({ addresses }: Texts, hasNoMarker: boolean): string {
  return hasNoMarker ? `${addresses.servedCopy} ${addresses.servedCopyNoMarker}` : addresses.servedCopy;
}

/** An address and, indented so that nothing else can pass for it, why it was not read. */
function failureRow(label: string, address: string, reason: string, labelWidth: number, indent = ''): string {
  const lines = wrap(reason, indent + ' '.repeat(labelWidth + 2));
  return `${[`${indent}${ownLabel(label, labelWidth)}  ${printablePath(address)}`, ...lines].join('\n')}\n`;
}

function notDownloadedReason({ addresses }: Texts, { reason, httpStatus }: NotDownloaded): string {
  return addresses.reasons[reason] + (httpStatus === null ? '' : ` ${addresses.httpStatus(httpStatus)}`);
}

function pageNotReadReason(texts: Texts, why: NotDownloaded): string {
  // Those that name the image, or its limit, have words of their own for a page.
  return notDownloadedReason({ ...texts, addresses: { ...texts.addresses, reasons: { ...texts.addresses.reasons, ...texts.pages.reasons } } }, why);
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
function summary(texts: Texts, { counts, unreadableFolders, notDownloaded, pagesRead, pagesNotRead, servedCopies, signatures, isPartial }: ScanTotals, verifier: string | null): string {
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
    ...(verifier === null ? [] : [...signatureCounts(texts, signatures, verifier), '']),
    ...(unreadableFolders > 0 ? [`${texts.foldersNotRead}: ${texts.number(unreadableFolders)}`] : []),
    ...(notDownloaded > 0 ? [`${texts.addresses.notDownloadedCount}: ${texts.number(notDownloaded)}`] : []),
    ...(pagesNotRead > 0 ? [`${texts.pages.notReadCount}: ${texts.number(pagesNotRead)}`] : []),
    ...(pagesRead > 0 ? wrap(texts.pages.mayBeMissing) : []),
    ...(servedCopies.images > 0 ? wrap(servedCopyNote(texts, servedCopies.withoutMarker > 0)) : []),
    texts.noMarkerWarning,
    texts.rulesVersion(RULES_VERSION),
    '',
  ].join('\n');
}

/** The outcomes of the checks, which c2patool made in this version. */
function signatureCounts(texts: Texts, { sound, invalid, failed, ingredientFailures }: SignatureCounts, verifier: string): string[] {
  const { signatureCheck, signatures, number } = texts;
  if (sound + invalid + failed === 0) return wrap(signatureCheck.none);
  return [
    ...wrap(signatureCheck.countsTitle(verifier)),
    ...countTable(texts, [
      [signatures.untrusted, sound],
      [signatures.invalid, invalid],
      [signatureCheck.failedCount, failed],
    ]),
    ...(ingredientFailures > 0 ? [`${signatureCheck.ingredientCount}: ${number(ingredientFailures)}`] : []),
    ...wrap(signatureCheck.meaning),
  ];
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
 * in the corpus result format. It is valid JSON after Ctrl-C too. Without a
 * `verifier` it has no key about one.
 */
export function jsonFormat(texts: Texts, verifier: string | null): Format {
  const problems = new Problems(texts);
  const pages: (PageFound & { readonly address: string })[] = [];
  let separator = '\n';
  const image = (path: string, page: string | null, result: DetectionResult, check: SignatureCheck | null) => {
    // The versions are the same for every file, and the reason is not in the corpus result format.
    const { status, error_reason, detector_version, rules_version, ...rest } = result;
    const entry = separator + json({ path, page, status, ...rest, ...(verifier !== null && { invalid_reason: result.signature_state === 'invalid' ? check : null }) });
    separator = ',\n';
    return entry;
  };

  return {
    ...problems.format,
    start: () =>
      `{\n"detector_version": ${json(DETECTOR_VERSION)},\n"rules_version": ${json(RULES_VERSION)},\n${verifier === null ? '' : `"c2patool_version": ${json(verifier)},\n`}"files": [`,
    file: (path, result, check) => image(path, null, result, check),
    servedCopy: image,
    page: (address, found) => {
      pages.push({ ...found, address });
      return problems.format.page(address, found);
    },
    end: ({ isPartial }) =>
      [
        '\n]',
        `"unreadable_folders": ${json(problems.unreadableFolders)}`,
        `"images_not_downloaded": ${json(problems.notDownloaded.map(({ address, page, reason, httpStatus }) => ({ path: address, page, reason, http_status: httpStatus })))}`,
        `"pages": ${json(
          pages.map(({ address, images, hasMore, embedded, unusable }) => ({
            path: address,
            images_found: images,
            more_images: hasMore,
            embedded_images: embedded,
            unusable_addresses: unusable,
          })),
        )}`,
        `"pages_not_read": ${json(problems.pagesNotRead.map(({ address, reason, httpStatus }) => ({ path: address, reason, http_status: httpStatus })))}`,
        `"partial": ${json(isPartial)}\n}\n`,
      ].join(',\n'),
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
  // A file gets the names as they are, a terminal must not obey them.
  const shown = process.stdout.isTTY ? printablePath : (path: string) => path;

  return {
    ...new Problems(texts).format,
    start: () => csvHeader(texts),
    file: (path, result) => csvRow(texts, shown(relative('', path)), result),
    servedCopy: (address, _page, result) => csvRow(texts, shown(address), result),
    end: () => '',
  };
}

/** What was not read, kept until the end of a Report that a program reads: it is told on stderr. */
class Problems {
  readonly unreadableFolders: string[] = [];
  readonly notDownloaded: (NotDownloaded & { readonly address: string; readonly page: string | null })[] = [];
  readonly pagesNotRead: (NotDownloaded & { readonly address: string })[] = [];
  readonly format: Pick<Format, 'notDownloaded' | 'page' | 'pageNotRead' | 'unreadableFolder' | 'warnings' | 'progress'>;

  constructor(texts: Texts) {
    const { addresses, pages } = texts;
    const incompletePages: string[] = [];
    const warning = (label: string, path: string, ...sentences: string[]) =>
      [`${label}: ${printablePath(path)}`, ...sentences].join('\n  ');

    this.format = {
      notDownloaded: (address, page, why) => {
        this.notDownloaded.push({ ...why, address, page });
        return '';
      },
      page: (address, found) => {
        const notes = pageNotes(texts, found);
        if (notes.length > 0) incompletePages.push(warning(pages.label, address, ...notes));
        return '';
      },
      pageNotRead: (address, why) => {
        this.pagesNotRead.push({ ...why, address });
        return '';
      },
      unreadableFolder: (path) => {
        this.unreadableFolders.push(path);
        return '';
      },
      warnings: ({ pagesRead, signatures, isPartial }) => [
        ...this.unreadableFolders.map((path) => warning(texts.folderNotRead, path)),
        ...this.pagesNotRead.map((why) => warning(pages.notRead, why.address, pageNotReadReason(texts, why))),
        ...incompletePages,
        ...this.notDownloaded.map((why) => warning(addresses.notDownloaded, why.address, notDownloadedReason(texts, why))),
        ...(signatures.failed > 0 ? [`${texts.signatureCheck.failedWarning}: ${texts.number(signatures.failed)}`] : []),
        ...(pagesRead > 0 ? [pages.mayBeMissing] : []),
        ...(isPartial ? [texts.partialReport] : []),
      ],
      progress: pages.progress,
    };
  }
}
