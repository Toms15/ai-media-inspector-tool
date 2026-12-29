import { openAsBlob } from 'node:fs';
import { basename, posix } from 'node:path';
import { detect, UNREADABLE, type DetectionResult } from '@imprinta/core';
import { countImage, DETECTED_STATUSES, isIgnored, needsALook, NO_COUNTS } from '@imprinta/report';
import { hostOf, isLocalHost } from './addresses.ts';
import { downloadImage, type NotDownloaded } from './download.ts';
import { findFiles, type NamedPath } from './files.ts';
import type { Format } from './formats.ts';
import { print } from './terminal.ts';

export interface ScanOutcome {
  readonly isPartial: boolean;
  /** Whether an image needs a look, or something could not be read or downloaded, so that nobody knows. */
  readonly needsALook: boolean;
}

/**
 * Reads the files under the named paths, and the images at the named addresses,
 * one at a time and prints the Report in the given format. `signal` ends the Scan
 * early, with a partial Report.
 */
export async function scan(named: readonly NamedPath[], format: Format, signal: AbortSignal): Promise<ScanOutcome> {
  let counts = NO_COUNTS;
  let unreadableFolders = 0;
  let notDownloaded = 0;
  const servedCopies = { images: 0, withoutMarker: 0 };
  let isPartial = false;

  await print(format.start());
  try {
    for await (const { path, kind } of findFiles(named, signal)) {
      if (kind === 'unreadable_folder') {
        unreadableFolders++;
        await print(format.unreadableFolder(path));
        continue;
      }

      if (kind === 'address') {
        const result = await readAddress(path, signal);
        if ('outcome' in result) {
          notDownloaded++;
          await print(format.notDownloaded(path, result));
          continue;
        }
        counts = countImage(counts, result);
        servedCopies.images++;
        if (result.status === 'no_marker') servedCopies.withoutMarker++;
        await print(format.image(path, result, true));
        continue;
      }

      const result = await read(path);
      if (isIgnored(basename(path), result)) continue;
      counts = countImage(counts, result);
      await print(format.image(path, result, false));
    }
  } catch (error) {
    if (!signal.aborted || error !== signal.reason) throw error;
    isPartial = true;
  }

  const totals = { counts, unreadableFolders, notDownloaded, servedCopies, isPartial };
  await print(format.end(totals));
  for (const warning of format.warnings(totals)) console.error(warning);
  return {
    isPartial,
    needsALook:
      unreadableFolders > 0 ||
      notDownloaded > 0 ||
      DETECTED_STATUSES.some((status) => needsALook(status) && counts.statuses[status] > 0),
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

/** Content types that do not say what the content is. */
const SAYS_NOTHING = /^(?:|(?:application|binary)\/(?:x-)?(?:octet-stream|binary))$/;

/**
 * Downloads the image at an address the person named and reads it. What tells an
 * image is its bytes or, when the core does not know them, what the site says of
 * them. The name in the address counts only when the site says nothing.
 */
async function readAddress(address: string, signal: AbortSignal): Promise<DetectionResult | NotDownloaded> {
  const url = new URL(address);
  const host = hostOf(url);
  const image = await downloadImage(address, isLocalHost(host) ? host : null, signal);
  if (image.outcome === 'not_downloaded') return image;

  const { bytes, contentType } = image;
  const result = await detect(bytes);
  if (contentType.startsWith('image/')) return result;
  const name = SAYS_NOTHING.test(contentType) ? posix.basename(url.pathname) : '';
  return isIgnored(name, result) ? { outcome: 'not_downloaded', reason: 'not_an_image', httpStatus: null } : result;
}
