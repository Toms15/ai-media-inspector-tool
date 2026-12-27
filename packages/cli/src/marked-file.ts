import {
  chmodSync,
  chownSync,
  closeSync,
  constants,
  linkSync,
  openAsBlob,
  openSync,
  renameSync,
  rmSync,
  statSync,
  type BigIntStats,
} from 'node:fs';
import { access, open, realpath, stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname, format, join, parse } from 'node:path';
import { mark, type Declaration, type RefusalReason } from '@imprinta/core';

/** What came of marking one file. `copy` is the path of the Marked copy, or null when the file itself was changed. */
export type FileOutcome =
  | { readonly outcome: 'marked'; readonly copy: string | null }
  | { readonly outcome: 'unchanged' }
  /** `existing` is what is in the way: a value in the file, untrusted, or the path of a file. */
  | {
      readonly outcome: 'refused';
      readonly reason: RefusalReason | 'copy_exists' | 'not_saved';
      readonly existing: string | null;
    };

const COPY_SUFFIX = '-ai';

/** The temporary file being written, removed also when the command is stopped halfway. */
let unfinished: string | null = null;
process.on('exit', () => {
  if (unfinished !== null) rmSync(unfinished, { force: true });
});

/**
 * Marks one file: into a new copy beside it or, `inPlace`, the file itself. The
 * result is written whole to a temporary file in the same folder, read back by
 * the detector, and only then given its name in one step. So whatever goes
 * wrong, the source is as it was and nothing else is left.
 */
export async function markFile(path: string, declaration: Declaration, inPlace: boolean): Promise<FileOutcome> {
  let source: Blob;
  let before: BigIntStats;
  let target: string;
  try {
    // A symlink goes on pointing at its file, which is the one changed.
    target = inPlace ? await realpath(path) : copyPath(path);
    before = await stat(path, { bigint: true });
    source = await openAsBlob(path);
  } catch {
    return refused('unreadable');
  }

  const result = await mark(source, declaration);
  if (result.outcome !== 'marked') return result;

  const temporary = join(dirname(target), `.imprinta-${randomUUID()}.tmp`);
  try {
    // A rename would replace a file that nobody may write to.
    if (inPlace) await access(target, constants.W_OK);
    await writeNew(temporary, result.file, Number(before.mode) & 0o777);
    const written = await mark(await openAsBlob(temporary), declaration);
    if (written.outcome !== 'unchanged') return refused('not_confirmed');

    // From here to the end nothing else runs, not even the end of the command on Ctrl-C.
    if (!isSame(before, statSync(path, { bigint: true }))) return refused('unreadable');
    keepOwnerAndMode(temporary, before, inPlace);
    if (inPlace) renameSync(temporary, target);
    else if (!giveNewName(temporary, target)) return refused('copy_exists', target);
    return { outcome: 'marked', copy: inPlace ? null : target };
  } catch (error) {
    return refused(error instanceof DOMException && error.name === 'NotReadableError' ? 'unreadable' : 'not_saved');
  } finally {
    rmSync(temporary, { force: true });
    unfinished = null;
  }
}

function refused(reason: Extract<FileOutcome, { outcome: 'refused' }>['reason'], existing: string | null = null): FileOutcome {
  return { outcome: 'refused', reason, existing };
}

/** `photos/a.jpg` gives `photos/a-ai.jpg`. */
function copyPath(path: string): string {
  const { dir, name, ext } = parse(path);
  return format({ dir, name: name + COPY_SUFFIX, ext });
}

/** Writes a file that must not exist, down to the disk. */
async function writeNew(path: string, content: Blob, mode: number): Promise<void> {
  unfinished = path; // Before it is there, so that no moment is missed.
  const file = await open(path, 'wx', mode);
  try {
    await file.writeFile(content.stream());
    await file.sync();
  } finally {
    await file.close();
  }
}

function isSame(before: BigIntStats, now: BigIntStats): boolean {
  return (['dev', 'ino', 'size', 'mtimeNs'] as const).every((field) => before[field] === now[field]);
}

/** Gives a new file the permissions of the source and, when it takes its place, its owner and group too. */
function keepOwnerAndMode(path: string, source: BigIntStats, withOwner: boolean): void {
  const { uid, gid, mode } = statSync(path, { bigint: true });
  // Only what differs: some disks keep neither, and refuse the change.
  if (withOwner && (uid !== source.uid || gid !== source.gid)) chownSync(path, Number(source.uid), Number(source.gid));
  if ((mode & 0o777n) !== (source.mode & 0o777n)) chmodSync(path, Number(source.mode) & 0o777);
}

/** Gives the temporary file a name that nothing has. False when something has it, even since a moment ago. */
function giveNewName(temporary: string, target: string): boolean {
  try {
    linkSync(temporary, target); // Unlike a rename, it never replaces a file.
    return true;
  } catch (error) {
    if (isTaken(error)) return false;
  }

  // A disk without hard links, such as a USB stick: an empty file takes the name first.
  try {
    closeSync(openSync(target, 'wx'));
  } catch (error) {
    if (isTaken(error)) return false;
    throw error;
  }
  try {
    renameSync(temporary, target);
  } catch (error) {
    rmSync(target, { force: true });
    throw error;
  }
  return true;
}

function isTaken(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'EEXIST';
}
