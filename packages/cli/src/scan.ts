import { openAsBlob } from 'node:fs';
import { basename, posix } from 'node:path';
import { detect, UNREADABLE, type DetectionResult } from '@imprinta/core';
import { countImage, DETECTED_STATUSES, hasImageExtension, isIgnored, needsALook, NO_COUNTS, type DownloadFailure } from '@imprinta/report';
import { hostOf, isLocalHost } from './addresses.ts';
import { downloadImage, downloadImageOrPage, type DownloadedImage, type DownloadedPage, type NotDownloaded } from './download.ts';
import { findFiles, type NamedPath } from './files.ts';
import type { Format } from './formats.ts';
import { decodePage, findImages } from './page.ts';
import { clearProgress, print, showProgress } from './terminal.ts';

/** Longest time for the images of one page, in milliseconds: 1,000 slow ones would take a day. */
const MAX_PAGE_TIME = 30 * 60_000;
/** After how many images in a row without an answer a site is not asked for those left in a page. */
const MAX_SILENCES = 3;
/** No answer came, unless `hasAnswered` says otherwise. */
const SILENCES: ReadonlySet<DownloadFailure> = new Set(['no_answer', 'host_not_found', 'connection']);
/** Nothing was asked for. */
const NOT_ASKED: ReadonlySet<DownloadFailure> = new Set(['private_address', 'site_given_up', 'page_too_slow']);

export interface ScanOutcome {
  readonly isPartial: boolean;
  /** Whether an image needs a look, or something could not be read or downloaded, so that nobody knows. */
  readonly needsALook: boolean;
}

/**
 * Reads the files under the named paths, and the images and web pages at the
 * named addresses, one at a time and prints the Report in the given format. `signal` ends the Scan
 * early, with a partial Report.
 */
export async function scan(named: readonly NamedPath[], format: Format, signal: AbortSignal): Promise<ScanOutcome> {
  let counts = NO_COUNTS;
  let unreadableFolders = 0;
  let notDownloaded = 0;
  const pages = { read: 0, notRead: 0, incomplete: 0 };
  const servedCopies = { images: 0, withoutMarker: 0 };
  let isPartial = false;

  /** The addresses already in the Report. */
  const seen = new Set<string>();

  const reportImage = async (address: string, page: string | null, answer: DownloadedImage | NotDownloaded) => {
    const result = await readImage(address, answer);
    if ('outcome' in result) {
      notDownloaded++;
      await print(format.notDownloaded(address, page, result));
      return;
    }
    counts = countImage(counts, result);
    servedCopies.images++;
    if (result.status === 'no_marker') servedCopies.withoutMarker++;
    await print(format.servedCopy(address, page, result));
  };

  const scanPage = async (page: string, { bytes, charset, address: place, privateHost }: DownloadedPage) => {
    const { addresses, ...rest } = findImages(decodePage(bytes, charset), place);
    const left = addresses.filter((address) => !seen.has(address));
    pages.read++;
    if (addresses.length === 0 || rest.hasMore || rest.unusable > 0) pages.incomplete++;
    await print(format.page(page, { ...rest, images: addresses.length, repeated: addresses.length - left.length }));

    /** How many images in a row each site gave no answer for. */
    const silences = new Map<string, number>();
    const start = performance.now();
    for (const [index, address] of left.entries()) {
      showProgress(format.progress(index + 1, left.length));
      const site = new URL(address).host;
      const silent = silences.get(site) ?? 0;
      let answer: DownloadedImage | NotDownloaded;
      if (performance.now() - start > MAX_PAGE_TIME) answer = notDownloadedFor('page_too_slow');
      else if (silent >= MAX_SILENCES) answer = notDownloadedFor('site_given_up');
      else {
        answer = await downloadImage(address, privateHost, signal);
        const isSilence = answer.outcome === 'not_downloaded' && !answer.hasAnswered && SILENCES.has(answer.reason);
        silences.set(site, isSilence ? silent + 1 : 0);
      }
      // One that was not asked for can still be, when the person names it too.
      if (answer.outcome === 'downloaded' || !NOT_ASKED.has(answer.reason)) seen.add(address);
      await reportImage(address, page, answer);
    }
  };

  await print(format.start());
  try {
    for await (const { path, kind } of findFiles(named, signal)) {
      if (kind === 'unreadable_folder') {
        unreadableFolders++;
        await print(format.unreadableFolder(path));
        continue;
      }

      if (kind === 'address') {
        if (seen.has(path)) continue;
        seen.add(path);
        const host = hostOf(new URL(path));
        const answer = await downloadImageOrPage(path, isLocalHost(host) ? host : null, signal);
        if (answer.outcome === 'page') await scanPage(path, answer);
        // When the site did not say what it is, only the name can tell.
        else if (answer.outcome === 'not_downloaded' && (answer.isPage || !hasImageExtension(nameIn(path)))) {
          pages.notRead++;
          await print(format.pageNotRead(path, answer));
        } else await reportImage(path, null, answer);
        continue;
      }

      const result = await read(path);
      if (isIgnored(basename(path), result)) continue;
      counts = countImage(counts, result);
      await print(format.file(path, result));
    }
  } catch (error) {
    if (!signal.aborted || error !== signal.reason) throw error;
    isPartial = true;
  }

  clearProgress();
  const totals = { counts, unreadableFolders, notDownloaded, pagesRead: pages.read, pagesNotRead: pages.notRead, servedCopies, isPartial };
  await print(format.end(totals));
  for (const warning of format.warnings(totals)) console.error(warning);
  return {
    isPartial,
    needsALook:
      unreadableFolders > 0 ||
      notDownloaded > 0 ||
      pages.notRead > 0 ||
      pages.incomplete > 0 ||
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
 * Reads what was downloaded from an address. What tells an image is its bytes
 * or, when the core does not know them, what the site says of them. The name in
 * the address counts only when the site says nothing.
 */
async function readImage(address: string, answer: DownloadedImage | NotDownloaded): Promise<DetectionResult | NotDownloaded> {
  if (answer.outcome === 'not_downloaded') return answer;

  const { bytes, contentType } = answer;
  const result = await detect(bytes);
  if (contentType.startsWith('image/')) return result;
  const name = SAYS_NOTHING.test(contentType) ? nameIn(address) : '';
  return isIgnored(name, result) ? notDownloadedFor('not_an_image') : result;
}

/** The name of the file in an address. */
function nameIn(address: string): string {
  return posix.basename(new URL(address).pathname);
}

function notDownloadedFor(reason: DownloadFailure): NotDownloaded {
  return { outcome: 'not_downloaded', reason, httpStatus: null, isPage: false, hasAnswered: false };
}
