import { randomUUID } from 'node:crypto';
import { constants, rmSync } from 'node:fs';
import { access, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, isAbsolute, join, resolve } from 'node:path';
import { run, type Answer } from './bounded-process.ts';
import { readReport, type Checked } from './c2patool-report.ts';
import { TRIAL_IMAGE } from './trial-image.ts';

/*
 * The one outside program the command starts, and only when asked to: the
 * c2patool that each person installs (ADR 0007).
 */

/** Longest time for one answer, in milliseconds. */
const MAX_TIME = 10_000;
/** Most bytes of the report on one image, and of the version. */
const MAX_REPORT = 8 * 1024 * 1024;
const MAX_VERSION = 1024;

/** Every fetch off: remote manifests, revoked certificates, identities. */
const SETTINGS = JSON.stringify({
  version: 1,
  core: { allowed_network_hosts: [], decode_identity_assertions: false },
  verify: { remote_manifest_fetch: false, ocsp_fetch: false, ocsp_fetch_should_override: false },
});
/** Not JSON: c2patool refuses them, if it reads them. */
const BROKEN_SETTINGS = '{';

const IS_WINDOWS = process.platform === 'win32';

/** Why there is no c2patool to use. `path` is what is wrong, null when it is not among the installed programs. */
export type NoC2patool =
  | { readonly problem: 'not_found'; readonly path: string | null }
  | { readonly problem: 'not_a_program' | 'not_c2patool' | FailedTrial | 'no_temporary_folder'; readonly path: string };
type FailedTrial = 'ignores_settings' | 'unfinished_trial' | 'full_temporary_folder';

/** The private folder with the settings and the image being checked, removed also when the command ends halfway. */
let folder: string | null = null;
process.on('exit', () => {
  if (folder !== null) rmSync(folder, { recursive: true, force: true });
});

export class C2patool {
  readonly version: string;
  readonly #program: string;
  readonly #folder: string;

  private constructor(program: string, version: string, folder: string) {
    this.#program = program;
    this.version = version;
    this.#folder = folder;
  }

  /** The program at `path`, or the installed one, once it has said its version and shown that it reads our settings. */
  static async open(path: string | null, signal: AbortSignal): Promise<C2patool | NoC2patool> {
    const program = path === null ? await findInstalled() : isAbsolute(path) ? path : `${process.cwd()}/${path}`; // `resolve` would drop a `link/..` without following it.
    if (program === null) return { problem: 'not_found', path };
    const problem = await problemWith(program);
    if (problem !== null) return { problem, path: path ?? program };

    try {
      // The system gives it a name nobody can guess, and lets only this person in.
      // In full: c2patool starts in another folder, and without its settings it would use the network.
      folder = await mkdtemp(join(resolve(tmpdir()), 'imprinta-'));
    } catch {
      return { problem: 'no_temporary_folder', path: tmpdir() };
    }
    const answer = await run(program, ['--version'], folder, { time: MAX_TIME, output: MAX_VERSION, signal });
    const version = /^c2patool v?(\d{1,9}(?:\.[\dA-Za-z+-]{1,32}){0,4})$/.exec(answer.output.trim())?.[1];
    if (answer.code !== 0 || version === undefined) return { problem: 'not_c2patool', path: path ?? program };
    const c2patool = new C2patool(program, version, folder);
    const failed = await c2patool.#tryOut(signal);
    if (failed === null) return c2patool;
    return { problem: failed, path: failed === 'full_temporary_folder' ? tmpdir() : (path ?? program) };
  }

  /**
   * Whether it reads the settings we give it: null if it does, otherwise what
   * went wrong. When it cannot see them, as in a container, it uses its own,
   * with the network, and says nothing. Before 0.26.6 it does not read settings
   * in JSON. So the same call, on an image of ours, must fail with broken
   * settings and work with the good ones, which stay for the checks.
   */
  async #tryOut(signal: AbortSignal): Promise<FailedTrial | null> {
    const image = join(this.#folder, 'trial.png');
    const settings = settingsIn(this.#folder);
    try {
      await writeFile(settings, BROKEN_SETTINGS, { flag: 'wx', mode: 0o600 });
      await writeFile(image, TRIAL_IMAGE, { flag: 'wx', mode: 0o600 });
      const { code: broken } = await this.#read(image, signal);
      // Stopped is not refused: null proves nothing.
      if (broken === null) return 'unfinished_trial';
      if (broken === 0) return 'ignores_settings';
      await writeFile(settings, SETTINGS);
      const { code: good } = await this.#read(image, signal);
      if (good === null) return 'unfinished_trial';
      return good === 0 ? null : 'ignores_settings';
    } catch {
      return 'full_temporary_folder'; // Only the writes can throw.
    } finally {
      await rm(image, { force: true, maxRetries: 3 }).catch(() => {});
    }
  }

  #read(image: string, signal: AbortSignal): Promise<Answer> {
    const args = [image, '--settings', settingsIn(this.#folder)];
    return run(this.#program, args, this.#folder, { time: MAX_TIME, output: MAX_REPORT, signal });
  }

  /** Whether our settings are where c2patool looks for them, as we wrote them. */
  async #hasSettings(): Promise<boolean> {
    return (await readFile(settingsIn(this.#folder), 'utf8').catch(() => null)) === SETTINGS;
  }

  /** Checks the signature of the file at a path. Null when that fails. Throws the signal's reason when aborted. */
  async checkFile(path: string, signal: AbortSignal): Promise<Checked | null> {
    if (!(await this.#hasSettings())) return null;
    // A full path, which never starts with a dash: no name can pass for an option.
    const { code, output } = await this.#read(resolve(path), signal);
    signal.throwIfAborted();
    // If the settings went away in the meantime, it may have used its own.
    return code === 0 && (await this.#hasSettings()) ? readReport(output) : null;
  }

  /** The same, for an image that is only in memory: it is on the disk no longer than its check. */
  async checkBytes(bytes: Uint8Array, signal: AbortSignal): Promise<Checked | null> {
    const path = join(this.#folder, randomUUID());
    try {
      await writeFile(path, bytes, { flag: 'wx', mode: 0o600 });
      return await this.checkFile(path, signal);
    } catch {
      signal.throwIfAborted();
      return null; // As when the disk is full.
    } finally {
      // If it is refused, as Windows can do, the whole folder goes at the end.
      await rm(path, { force: true, maxRetries: 3 }).catch(() => {});
    }
  }
}

function settingsIn(folder: string): string {
  return join(folder, 'settings.json');
}

/**
 * The first c2patool in the folders of PATH that are written in full. An empty
 * entry, or a relative one, would lead to the current folder, which can hold
 * anything, such as what came with the images.
 */
async function findInstalled(): Promise<string | null> {
  for (const entry of (process.env.PATH ?? '').split(delimiter)) {
    const place = IS_WINDOWS ? entry.replaceAll('"', '') : entry;
    // On Windows `\folder` counts as absolute, but its drive is that of the current folder.
    if (!(IS_WINDOWS ? /^(?:[a-z]:[\\/]|\\\\)/i.test(place) : isAbsolute(place))) continue;
    const program = join(place, IS_WINDOWS ? 'c2patool.exe' : 'c2patool');
    if ((await problemWith(program)) === null) return program;
  }
  return null;
}

async function problemWith(program: string): Promise<'not_found' | 'not_a_program' | null> {
  try {
    // On Windows a .bat or a .cmd needs a shell, which is never used.
    if (!(await stat(program)).isFile() || (IS_WINDOWS && !/\.exe$/i.test(program))) return 'not_a_program';
  } catch {
    return 'not_found';
  }
  return access(program, constants.X_OK).then(
    () => null,
    () => 'not_a_program',
  );
}
