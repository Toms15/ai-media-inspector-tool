import { openAsBlob } from 'node:fs';
import { stat } from 'node:fs/promises';
import { basename, posix } from 'node:path';
import { applySignatureOutcome, detect, UNREADABLE, type DetectionResult } from '@imprinta/core';
import {
  countImage,
  countSignature,
  DETECTED_STATUSES,
  hasImageExtension,
  isIgnored,
  needsALook,
  NO_COUNTS,
  NO_SIGNATURES,
  type DownloadFailure,
  type SignatureCheck,
} from '@imprinta/report';
import { hostOf, isLocalHost } from './addresses.ts';
import type { Checked } from './c2patool-report.ts';
import type { C2patool } from './c2patool.ts';
import { downloadImage, downloadImageOrPage, type DownloadedImage, type DownloadedPage, type NotDownloaded } from './download.ts';
import { findFiles, isSame, type NamedPath } from './files.ts';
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
 * named addresses, one at a time and prints the Report in the given format. With `c2patool` it
 * checks the signatures too. `signal` ends the Scan early, with a partial Report.
 */
export async function scan(
  named: readonly NamedPath[],
  format: Format,
  c2patool: C2patool | null,
  signal: AbortSignal,
): Promise<ScanOutcome> {
  let counts = NO_COUNTS;
  let signatures = NO_SIGNATURES;
  let unreadableFolders = 0;
  let notDownloaded = 0;
  const pages = { read: 0, notRead: 0, incomplete: 0 };
  const servedCopies = { images: 0, withoutMarker: 0 };
  let isPartial = false;

  /** The addresses already in the Report. */
  const seen = new Set<string>();

  const count = ({ result, check }: CheckedImage) => {
    counts = countImage(counts, result);
    if (check !== null) signatures = countSignature(signatures, check, result);
  };

  const reportImage = async (address: string, page: string | null, answer: DownloadedImage | NotDownloaded) => {
    const found = answer.outcome === 'downloaded' ? await readImage(address, answer) : answer;
    if (found.outcome === 'not_downloaded') {
      notDownloaded++;
      await print(format.notDownloaded(address, page, found));
      return;
    }
    const { bytes, result } = found;
    const image = c2patool && hasStore(result) ? withSignature(result, await c2patool.checkBytes(bytes, signal)) : { result, check: null };
    count(image);
    servedCopies.images++;
    if (image.result.status === 'no_marker') servedCopies.withoutMarker++;
    await print(format.servedCopy(address, page, image.result, image.check));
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

      const image = c2patool ? await readAndCheck(path, c2patool, signal) : { result: await read(path), check: null };
      if (isIgnored(basename(path), image.result)) continue;
      count(image);
      await print(format.file(path, image.result, image.check));
    }
  } catch (error) {
    if (!signal.aborted || error !== signal.reason) throw error;
    isPartial = true;
  }

  clearProgress();
  const totals = { counts, unreadableFolders, notDownloaded, pagesRead: pages.read, pagesNotRead: pages.notRead, servedCopies, signatures, isPartial };
  await print(format.end(totals));
  for (const warning of format.warnings(totals)) console.error(warning);
  return {
    isPartial,
    needsALook:
      unreadableFolders > 0 ||
      notDownloaded > 0 ||
      pages.notRead > 0 ||
      pages.incomplete > 0 ||
      signatures.failed > 0 ||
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

/** What was read of an image and, when it was asked for and there is one, what came of checking its signature. */
interface CheckedImage {
  readonly result: DetectionResult;
  readonly check: SignatureCheck | null;
}

/** Whether there is a signature to check. That of a manifest kept online is not in the file. */
function hasStore({ c2pa }: DetectionResult): boolean {
  return c2pa.presence === 'embedded';
}

function withSignature(result: DetectionResult, checked: Checked | null): CheckedImage {
  return checked ? { result: applySignatureOutcome(result, checked.outcome), check: checked.check } : { result, check: 'failed' };
}

/** Reads a file and checks its signature. If the file changed between the two, the check was of something else: it does not count. */
async function readAndCheck(path: string, c2patool: C2patool, signal: AbortSignal): Promise<CheckedImage> {
  const now = () => stat(path, { bigint: true }).catch(() => null);
  const before = await now();
  const result = await read(path);
  if (!hasStore(result)) return { result, check: null };
  const checked = await c2patool.checkFile(path, signal);
  const after = await now();
  return withSignature(result, before && after && isSame(before, after) ? checked : null);
}

/** Content types that do not say what the content is. */
const SAYS_NOTHING = /^(?:|(?:application|binary)\/(?:x-)?(?:octet-stream|binary))$/;

interface ReadImage {
  readonly outcome: 'read';
  readonly bytes: Uint8Array;
  readonly result: DetectionResult;
}

/**
 * Reads what was downloaded from an address. What tells an image is its bytes
 * or, when the core does not know them, what the site says of them. The name in
 * the address counts only when the site says nothing.
 */
async function readImage(address: string, { bytes, contentType }: DownloadedImage): Promise<ReadImage | NotDownloaded> {
  const result = await detect(bytes);
  const image = { outcome: 'read', bytes, result } as const;
  if (contentType.startsWith('image/')) return image;
  const name = SAYS_NOTHING.test(contentType) ? nameIn(address) : '';
  return isIgnored(name, result) ? notDownloadedFor('not_an_image') : image;
}

/** The name of the file in an address. */
function nameIn(address: string): string {
  return posix.basename(new URL(address).pathname);
}

function notDownloadedFor(reason: DownloadFailure): NotDownloaded {
  return { outcome: 'not_downloaded', reason, httpStatus: null, isPage: false, hasAnswered: false };
}
