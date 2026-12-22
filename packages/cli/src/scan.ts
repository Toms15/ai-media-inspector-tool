import { openAsBlob } from 'node:fs';
import { basename } from 'node:path';
import { detect, RULES_VERSION } from '@ai-media-inspector/core';
import {
  countStatus,
  DETECTED_STATUSES,
  errorText,
  isIgnored,
  needsALook,
  NO_IMAGES,
  type Reading,
  type StatusCounts,
  type Texts,
} from '@ai-media-inspector/report';
import { findFiles, type NamedPath } from './files.ts';
import { print, printable } from './terminal.ts';

export interface ScanOptions {
  readonly texts: Texts;
  /** List every file, and not only those that need a look. */
  readonly all: boolean;
  /** Ends the Scan early, with a partial Report. */
  readonly signal: AbortSignal;
}

export interface ScanOutcome {
  readonly isPartial: boolean;
  /** Whether a file needs a look, or a folder could not be read, so that nobody knows. */
  readonly needsALook: boolean;
}

/** A file that could not even be opened. */
const UNREADABLE: Reading = { status: 'error', error: 'failed', error_reason: 'unreadable_file' };

/**
 * Reads the files under the named paths one at a time and prints the Report:
 * each file as soon as it is read, so that nothing piles up in memory, then the
 * counts.
 */
export async function scan(named: readonly NamedPath[], { texts, all, signal }: ScanOptions): Promise<ScanOutcome> {
  let counts = NO_IMAGES;
  let unreadableFolders = 0;
  let isPartial = false;

  const labels = [...Object.values(texts.statuses), texts.folderNotRead];
  const labelWidth = Math.max(...labels.map((label) => label.length));
  const list = (label: string, path: string) => print(`${label.padEnd(labelWidth)}  ${printable(path)}`);

  try {
    for await (const { path, kind } of findFiles(named, signal)) {
      if (kind === 'unreadable_folder') {
        unreadableFolders++;
        await list(texts.folderNotRead, path);
        continue;
      }

      const reading = await read(path);
      if (isIgnored(basename(path), reading)) continue;
      counts = countStatus(counts, reading.status);

      if (!all && !needsALook(reading.status)) continue;
      await list(texts.statuses[reading.status], path);
      const problem = errorText(texts, reading);
      // Indented, so that no file name can pass for it: every file starts its own line.
      if (problem !== null) await print(`${' '.repeat(labelWidth)}  ${problem}`);
    }
  } catch (error) {
    if (!signal.aborted || error !== signal.reason) throw error;
    isPartial = true;
  }

  await print(summary(texts, counts, unreadableFolders, isPartial));
  return {
    isPartial,
    needsALook: unreadableFolders > 0 || DETECTED_STATUSES.some((status) => needsALook(status) && counts[status] > 0),
  };
}

async function read(path: string): Promise<Reading> {
  let file: Blob;
  try {
    file = await openAsBlob(path);
  } catch {
    return UNREADABLE;
  }
  return detect(file);
}

/** What closes the Report, after the list of files. */
function summary(texts: Texts, counts: StatusCounts, unreadableFolders: number, isPartial: boolean): string {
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
  ].join('\n');
}
