import { spawn } from 'node:child_process';
import type { LookupAddress } from 'node:dns';
import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import { isIP, setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { pipeline } from 'node:stream/promises';
import { TLSSocket } from 'node:tls';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { DETECTOR_VERSION } from '@imprinta/core';
import type { DownloadFailure } from '@imprinta/report';
import { hasCredentials, hostOf, isLocalHost, isPublicAddress } from './addresses.ts';

/*
 * The one place that uses the network (ADR 0005). The server is hostile: it can
 * lie, never end, or lead somewhere else. One request at a time, each on a
 * connection of its own, and nothing is written to disk from here.
 */

/** Most bytes of an image, as they arrive and once decompressed. */
const MAX_IMAGE_SIZE = 50_000_000;
/** The same, of the HTML of a web page. */
const MAX_PAGE_SIZE = 10_000_000;
/** Longest wait for the headers of one answer, in milliseconds, from the search of the host on. */
const MAX_ANSWER_TIME = 30_000;
/** Longest download, in milliseconds, redirects included. */
const MAX_DOWNLOAD_TIME = 120_000;
const MAX_REDIRECTS = 5;
// Node's 250 ms for each IP address of a site but the last would lose a site that is only slow.
setDefaultAutoSelectFamilyAttemptTimeout(2_000);
/** Most bytes of the headers of an answer: Node's own limit, whatever its options say. */
const MAX_HEADERS_SIZE = 16_384;

export interface DownloadedImage {
  readonly outcome: 'downloaded';
  readonly bytes: Uint8Array;
  /** What the site says it is, in lower case and without parameters: untrusted, and empty when it says nothing. */
  readonly contentType: string;
}

export interface DownloadedPage {
  readonly outcome: 'page';
  readonly bytes: Uint8Array;
  /** The text encoding the site declares: untrusted, and empty when it says nothing. */
  readonly charset: string;
  /** Where the page was, after the redirects. */
  readonly address: string;
  /** The one host its images may be on although it is private. Null once a redirect has led somewhere else. */
  readonly privateHost: string | null;
}

export interface NotDownloaded {
  readonly outcome: 'not_downloaded';
  readonly reason: DownloadFailure;
  /** The code of the answer, when that is the reason. */
  readonly httpStatus: number | null;
  /** Whether the site had already said that it is a web page. */
  readonly isPage: boolean;
  /** Whether a site had answered, if only with a redirect or a part of the content. */
  readonly hasAnswered: boolean;
}

/** Why a download ended. Never leaves this file. */
class Failure extends Error {
  readonly reason: DownloadFailure;
  readonly httpStatus: number | null;

  constructor(reason: DownloadFailure, httpStatus: number | null = null) {
    super(reason);
    this.reason = reason;
    this.httpStatus = httpStatus;
  }
}

/**
 * Downloads an image into memory. `privateHost` is the one host that may be
 * private, because the person wrote it, or the page the image is in. Throws the
 * signal's reason when aborted.
 */
export async function downloadImage(address: string, privateHost: string | null, signal: AbortSignal): Promise<DownloadedImage | NotDownloaded> {
  const download = await downloadImageOrPage(address, privateHost, signal, false);
  // Never a page: with `false` it is a failure already, before its content is read.
  return download.outcome === 'page' ? { outcome: 'not_downloaded', reason: 'web_page', httpStatus: null, isPage: true, hasAnswered: true } : download;
}

/** The same, of an address that can also be that of a web page: what the site answers tells which, in one request. */
export async function downloadImageOrPage(
  address: string,
  privateHost: string | null,
  signal: AbortSignal,
  mayBePage = true,
): Promise<DownloadedImage | DownloadedPage | NotDownloaded> {
  signal.throwIfAborted();
  let isPage = false;
  let hasAnswered = false;
  try {
    return await within(MAX_DOWNLOAD_TIME, 'too_slow', signal, async (signal) => {
      const { response, ...place } = await follow(new URL(address), privateHost, signal, () => (hasAnswered = true));
      try {
        const type = response.headers['content-type'] ?? '';
        const contentType = type.split(';', 1).join().trim().toLowerCase();
        isPage = contentType === 'text/html' || contentType === 'application/xhtml+xml';
        if (!isPage) return { outcome: 'downloaded', bytes: await readBody(response, MAX_IMAGE_SIZE, signal), contentType };
        if (!mayBePage) throw new Failure('web_page');
        const charset = /;\s*charset\s*=\s*"?([^\s;"]+)/i.exec(type)?.[1] ?? '';
        return { outcome: 'page', bytes: await readBody(response, MAX_PAGE_SIZE, signal), charset, ...place };
      } finally {
        response.destroy();
      }
    });
  } catch (error) {
    if (!(error instanceof Failure)) throw error;
    return { outcome: 'not_downloaded', reason: error.reason, httpStatus: error.httpStatus, isPage, hasAnswered };
  }
}

/** Does `work` with a signal that is also aborted, for `reason`, after `time` milliseconds. Once aborted, whatever error `work` ends with, the signal's reason is thrown. */
async function within<Result>(
  time: number,
  reason: DownloadFailure,
  signal: AbortSignal,
  work: (signal: AbortSignal) => Promise<Result>,
): Promise<Result> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Failure(reason)), time);
  const either = AbortSignal.any([signal, controller.signal]);
  try {
    return await work(either);
  } catch (error) {
    either.throwIfAborted();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** The answer that has the content, and where it was, after the redirects. Every address is checked as if it were the first. */
async function follow(
  url: URL,
  privateHost: string | null,
  signal: AbortSignal,
  onAnswer: () => void,
): Promise<{ readonly response: IncomingMessage; readonly address: string; readonly privateHost: string | null }> {
  for (let redirects = 0; ; redirects++) {
    // Once somewhere else, nothing leads back: a public site never leads to a private address.
    if (hostOf(url) !== privateHost) privateHost = null;
    const response = await within(MAX_ANSWER_TIME, 'no_answer', signal, async (signal) =>
      request(url, await addressesOf(url, privateHost !== null, signal), signal),
    );
    onAnswer();
    const { statusCode: status = 0 } = response;
    if (status === 200) return { response, address: url.href, privateHost };

    response.destroy();
    const { location } = response.headers;
    if (![301, 302, 303, 307, 308].includes(status) || location === undefined) throw new Failure(failureOf(status), status);
    if (redirects === MAX_REDIRECTS) throw new Failure('too_many_redirects');
    // Node reads headers as Latin-1, and sites write UTF-8.
    const next = URL.parse(Buffer.from(location, 'latin1').toString(), url.href);
    if (next === null || !['http:', 'https:'].includes(next.protocol) || hasCredentials(next)) throw new Failure('bad_redirect');
    next.hash = '';
    url = next;
  }
}

function failureOf(status: number): DownloadFailure {
  if (status === 404 || status === 410) return 'not_found';
  return [401, 403, 407, 429, 451].includes(status) ? 'refused' : 'other_answer';
}

/** What the names looked up lead to, for the whole Scan: each search is a process, and a site often has more than one image. */
const known = new Map<string, readonly LookupAddress[]>();

/**
 * The IP addresses to connect to, all checked. The connection uses these and
 * looks nothing up again, so that a name cannot change in between. A name with
 * even one private address is refused.
 */
async function addressesOf(url: URL, mayBePrivate: boolean, signal: AbortSignal): Promise<readonly LookupAddress[]> {
  const host = hostOf(url);
  // Some names are private whatever the network answers, and are not even looked up.
  if (!mayBePrivate && isLocalHost(host)) throw new Failure('private_address');
  const family = isIP(host);
  const addresses = family === 0 ? (known.get(host) ?? (await lookUpHost(host, signal))) : [{ address: host, family }];
  if (addresses.length === 0) throw new Failure('host_not_found');
  if (family === 0) known.set(host, addresses);
  if (!mayBePrivate && !addresses.every(({ address }) => isPublicAddress(address))) throw new Failure('private_address');
  return addresses;
}

/** Writes what the system knows of a name, hosts file included, as JSON. Not to standard output, where a module that NODE_OPTIONS loads can print too. */
const LOOK_UP = `require('node:dns').lookup(process.argv[1], { all: true }, (error, addresses) => {
  require('node:fs').writeSync(3, JSON.stringify(error ? [] : addresses));
});`;

/**
 * The IP addresses of a name, none when it is not found. In a process of its
 * own, since Node cannot stop a search, and does not exit before it ends, not
 * even with `process.exit`.
 */
function lookUpHost(host: string, signal: AbortSignal): Promise<readonly LookupAddress[]> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    // Detached, or Ctrl-C would end it too, and look like a name that is not found.
    const child = spawn(process.execPath, ['-e', LOOK_UP, '--', host], {
      detached: true,
      stdio: ['ignore', 'ignore', 'ignore', 'pipe'],
      windowsHide: true,
    });
    const stop = () => {
      child.kill('SIGKILL');
      reject(signal.reason);
    };
    signal.addEventListener('abort', stop, { once: true });
    let output = '';
    child.stdio[3]?.on('data', (chunk) => (output += chunk));
    child.on('error', () => resolve([]));
    child.on('close', (code) => {
      signal.removeEventListener('abort', stop);
      resolve(code === 0 ? JSON.parse(output) : []); // Written by LOOK_UP, whole when it ended by itself.
    });
  });
}

/** Asks for `url` on a new connection to one of `addresses`, and gives the answer once its headers are read. */
function request(url: URL, addresses: readonly LookupAddress[], signal: AbortSignal): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const [first] = addresses;
    const request = (url.protocol === 'https:' ? https : http).request(url, {
      // An agent of its own: no connection is reused, and no proxy is taken from the environment.
      agent: false,
      // Not called when the host is an IP address, the one that was checked.
      lookup: (_host, { all }, callback) => {
        if (all) callback(null, [...addresses]);
        else callback(null, first?.address ?? '', first?.family);
      },
      rejectUnauthorized: true, // Whatever NODE_TLS_REJECT_UNAUTHORIZED says.
      maxHeaderSize: MAX_HEADERS_SIZE,
      // No image format is preferred: a site that converts images to please a browser may drop their metadata.
      headers: { 'User-Agent': `imprinta/${DETECTOR_VERSION}`, Accept: '*/*', 'Accept-Encoding': 'identity' },
    });
    const stop = () => {
      reject(signal.reason);
      request.destroy();
    };
    signal.addEventListener('abort', stop, { once: true });
    request.on('response', (response) => {
      signal.removeEventListener('abort', stop);
      resolve(response);
    });
    // It stays after the answer too, when the body reports its own errors.
    request.on('error', (error) => reject(new Failure(connectionFailure(error, request.socket))));
    // An answer that is not one, such as a change of protocol, closes without an error.
    request.on('close', () => reject(new Failure('bad_answer')));
    request.end();
  });
}

function connectionFailure(error: Error, socket: unknown): DownloadFailure {
  const code = codeOf(error);
  if (socket instanceof TLSSocket && socket.authorizationError) {
    if (code === 'CERT_HAS_EXPIRED' || code === 'CERT_NOT_YET_VALID') return 'certificate_expired';
    return code === 'ERR_TLS_CERT_ALTNAME_INVALID' ? 'certificate_other_site' : 'certificate';
  }
  return code.startsWith('HPE_') ? 'bad_answer' : 'connection';
}

function codeOf(error: unknown): string {
  return error instanceof Error && 'code' in error ? String(error.code) : '';
}

/** The body, decompressed. What the site declares about its length is never trusted. */
async function readBody(response: IncomingMessage, maxSize: number, signal: AbortSignal): Promise<Uint8Array> {
  const encoding = (response.headers['content-encoding'] ?? 'identity').trim().toLowerCase();
  let bytes = new Uint8Array(65_536);
  let size = 0;
  // Copied into one array: a server can send a byte at a time, and as many small ones would fill the memory.
  const limited = (body: AsyncIterable<Uint8Array>) => upTo(maxSize, body);
  const collect = async (body: AsyncIterable<Uint8Array>) => {
    for await (const chunk of limited(body)) {
      if (size + chunk.length > bytes.length) {
        const larger = new Uint8Array(Math.min(Math.max(bytes.length * 2, size + chunk.length), maxSize));
        larger.set(bytes.subarray(0, size));
        bytes = larger;
      }
      bytes.set(chunk, size);
      size += chunk.length;
    }
  };

  try {
    if (encoding === 'identity' || encoding === '') await pipeline(response, collect, { signal });
    else await pipeline(response, limited, decoderOf(encoding), collect, { signal });
  } catch (error) {
    if (error instanceof Failure) throw error;
    const code = codeOf(error);
    if (code === '') throw error; // A defect of ours.
    // The codes of zlib and Brotli: the compressed data is corrupt.
    throw new Failure(/^(?:Z_|ERR_(?:_|BR))/.test(code) ? 'bad_answer' : 'connection');
  }
  // Without a length, Node ends the body as if it were whole when the connection is reset.
  if (response.socket.errored) throw new Failure('connection');
  return bytes.subarray(0, size);
}

/** The same chunks, until they are more than `maxSize` bytes. */
async function* upTo(maxSize: number, body: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
  let size = 0;
  for await (const chunk of body) {
    size += chunk.length;
    if (size > maxSize) throw new Failure('too_large');
    yield chunk;
  }
}

function decoderOf(encoding: string) {
  switch (encoding) {
    case 'gzip':
    case 'x-gzip':
      return createGunzip();
    case 'deflate':
      return createInflate();
    case 'br':
      return createBrotliDecompress();
    default:
      throw new Failure('bad_answer');
  }
}
