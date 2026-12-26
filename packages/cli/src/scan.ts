import { openAsBlob } from 'node:fs';
import { basename } from 'node:path';
import { detect, UNREADABLE, type DetectionResult } from '@ai-media-inspector/core';
import { countStatus, DETECTED_STATUSES, isIgnored, needsALook, NO_IMAGES } from '@ai-media-inspector/report';
import { findFiles, type NamedPath } from './files.ts';
import type { Format } from './formats.ts';
import { print } from './terminal.ts';

export interface ScanOutcome {
  readonly isPartial: boolean;
  /** Whether a file needs a look, or a folder could not be read, so that nobody knows. */
  readonly needsALook: boolean;
}

/**
 * Reads the files under the named paths one at a time and prints the Report in
 * the given format. `signal` ends the Scan early, with a partial Report.
 */
export async function scan(named: readonly NamedPath[], format: Format, signal: AbortSignal): Promise<ScanOutcome> {
  let counts = NO_IMAGES;
  let unreadableFolders = 0;
  let isPartial = false;

  await print(format.start());
  try {
    for await (const { path, kind } of findFiles(named, signal)) {
      if (kind === 'unreadable_folder') {
        unreadableFolders++;
        await print(format.unreadableFolder(path));
        continue;
      }

      const result = await read(path);
      if (isIgnored(basename(path), result)) continue;
      counts = countStatus(counts, result.status);
      await print(format.image(path, result));
    }
  } catch (error) {
    if (!signal.aborted || error !== signal.reason) throw error;
    isPartial = true;
  }

  const totals = { counts, unreadableFolders, isPartial };
  await print(format.end(totals));
  for (const warning of format.warnings(totals)) console.error(warning);
  return {
    isPartial,
    needsALook: unreadableFolders > 0 || DETECTED_STATUSES.some((status) => needsALook(status) && counts[status] > 0),
  };
}

async function read(path: string): Promise<DetectionResult> {
  let file: Blob;
  try {
    file = await openAsBlob(path);
  } catch {
    return UNREADABLE;
  }
  return detect(file);
}
