import type { Dirent } from 'node:fs';
import { lstat, readdir, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, normalize, relative, resolve } from 'node:path';

/** A path a person named on the command line. */
export interface NamedPath {
  readonly path: string;
  readonly kind: 'file' | 'folder' | 'missing' | 'other';
}

/** Something a Scan reports on: a file to read, or a folder whose content cannot be listed. */
export interface Found {
  readonly path: string;
  readonly kind: 'file' | 'unreadable_folder';
}

/**
 * What a named path is. A symlink named directly is followed: it is what the
 * person asked for. Pipes and devices are `other`: opening one could wait forever.
 */
export async function lookUp(path: string): Promise<NamedPath> {
  try {
    const stats = await stat(path);
    const kind = stats.isFile() ? 'file' : stats.isDirectory() ? 'folder' : 'other';
    return { path: await withoutLinkBeforeUp(path), kind };
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : undefined;
    // Anything else, such as a parent folder that cannot be entered, says the
    // path is unreadable, not that it is wrong. Reading it gives the error.
    return { path, kind: code === 'ENOENT' || code === 'ENOTDIR' ? 'missing' : 'file' };
  }
}

/**
 * The same path, unless it has a symlink before a `..`. The system goes up from
 * the folder the link points to, while `join`, `relative` and `resolve` drop
 * both names without looking at the disk: such a path gets the real folder in
 * place of all that comes up to its last `..`.
 */
async function withoutLinkBeforeUp(path: string): Promise<string> {
  const [upward] = /^(?:.*\/)?\.\.(?=\/|$)/s.exec(path) ?? [];
  if (upward === undefined) return path;
  const real = await realpath(upward).catch(() => null);
  if (real === null || real === (await realpath(normalize(upward)).catch(() => null))) return path;
  return join(isAbsolute(path) ? real : relative('', real) || '.', path.slice(upward.length));
}

/**
 * The files under the named paths, one at a time and each only once. Throws the
 * signal's reason when aborted before the end.
 */
export async function* findFiles(named: readonly NamedPath[], signal: AbortSignal): AsyncGenerator<Found> {
  // Real paths already visited. A single path cannot lead to the same file twice.
  const visited = named.length > 1 ? new Set<string>() : null;

  for (const { path, kind } of named) {
    signal.throwIfAborted();
    const real = visited ? await realpath(path).catch(() => resolve(path)) : path;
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
