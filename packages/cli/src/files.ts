import type { BigIntStats, Dirent } from 'node:fs';
import { lstat, readdir, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, normalize, relative, resolve } from 'node:path';
import { withoutPassword } from './addresses.ts';

/** A path, or an address, that a person named on the command line. */
export interface NamedPath {
  readonly path: string;
  /** Equal for two only when they lead to the same place. */
  readonly key: string;
  readonly kind: 'file' | 'folder' | 'missing' | 'other' | 'address' | 'bad_address' | 'credentials';
}

/** Something a Scan reports on: a file to read, an address to ask for, or a folder whose content cannot be listed. */
export interface Found {
  readonly path: string;
  readonly kind: 'file' | 'address' | 'unreadable_folder';
}

/**
 * What a named path is. A symlink named directly is followed: it is what the
 * person asked for. Pipes and devices are `other`: opening one could wait forever.
 */
export async function lookUp(path: string): Promise<NamedPath> {
  const followed = await withoutLinkBeforeUp(path);
  // `resolve` would drop a `folder/..` that could not be followed, and give the key of another file.
  const key = followed === null ? path : resolve(followed);
  try {
    const stats = await stat(path);
    const kind = stats.isFile() ? 'file' : stats.isDirectory() ? 'folder' : 'other';
    return { path: followed ?? path, key, kind };
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : undefined;
    // A name too long to exist, when it is a mistyped address with a long password: the Report would show it.
    if (code === 'ENAMETOOLONG' && withoutPassword(path) !== path) return { path, key, kind: 'missing' };
    // Anything else, such as a parent folder that cannot be entered, says the
    // path is unreadable, not that it is wrong. Reading it gives the error.
    return { path, key, kind: code === 'ENOENT' || code === 'ENOTDIR' ? 'missing' : 'file' };
  }
}

/**
 * The same path, unless it has a symlink before a `..`. The system goes up from
 * the folder the link points to, while `join`, `relative` and `resolve` drop
 * both names without looking at the disk: such a path gets the real folder in
 * place of all that comes up to its last `..`. Null when that folder cannot be
 * looked up.
 */
async function withoutLinkBeforeUp(path: string): Promise<string | null> {
  const [upward] = /^(?:.*\/)?\.\.(?=\/|$)/s.exec(path) ?? [];
  if (upward === undefined) return path;
  const real = await realPath(upward);
  if (real === null) return null;
  if (real === (await realpath(normalize(upward)).catch(() => null))) return path;
  return join(isAbsolute(path) ? real : relative('', real) || '.', path.slice(upward.length));
}

/**
 * The real path, or null when the system cannot reach it. `realpath` alone would
 * go up from a folder that cannot be entered, as in `locked/..`.
 */
async function realPath(path: string): Promise<string | null> {
  try {
    await stat(path);
    return await realpath(path);
  } catch {
    return null;
  }
}

/**
 * The files under the named paths, each only once, and the named addresses, one
 * at a time. An address named twice comes twice: it can also be in a web page,
 * which only the Scan knows. Throws the signal's reason when aborted before the end.
 */
export async function* findFiles(named: readonly NamedPath[], signal: AbortSignal): AsyncGenerator<Found> {
  // Real paths already visited. A single path cannot lead to the same file twice.
  const visited = named.length > 1 ? new Set<string>() : null;

  for (const { path, key, kind } of named) {
    signal.throwIfAborted();
    if (kind === 'address') {
      yield { path, kind };
      continue;
    }
    const real = visited ? (await realPath(path)) ?? key : path;
    if (kind === 'folder') yield* walk(path, real, visited, signal);
    else if (isFirstVisit(real, visited)) yield { path, kind: 'file' };
  }
}

/**
 * The files in a folder and its subfolders, in the order of their names. Hidden
 * entries, symlinks, pipes and devices are skipped.
 */
async function* walk(
  folder: string,
  realFolder: string,
  visited: Set<string> | null,
  signal: AbortSignal,
): AsyncGenerator<Found> {
  if (!isFirstVisit(realFolder, visited)) return;

  let entries: Dirent[];
  try {
    entries = await readdir(folder, { withFileTypes: true });
  } catch {
    yield { path: folder, kind: 'unreadable_folder' };
    return;
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : 1));

  for (const entry of entries) {
    signal.throwIfAborted();
    if (entry.name.startsWith('.')) continue;
    const path = join(folder, entry.name);
    const real = join(realFolder, entry.name);
    if (!entry.isDirectory() && !entry.isFile()) continue;
    // The list can be minutes old in a big folder: the entry may have become a
    // symlink since. One that is gone goes on, to be reported as unreadable.
    const current = await lstat(path).catch(() => entry);
    if (current.isDirectory()) yield* walk(path, real, visited, signal);
    else if (current.isFile() && isFirstVisit(real, visited)) yield { path, kind: 'file' };
  }
}

function isFirstVisit(real: string, visited: Set<string> | null): boolean {
  if (visited?.has(real)) return false;
  visited?.add(real);
  return true;
}

/** Whether a file is as it was, by what the system says of it. */
export function isSame(before: BigIntStats, now: BigIntStats): boolean {
  return (['dev', 'ino', 'size', 'mtimeNs'] as const).every((field) => before[field] === now[field]);
}
