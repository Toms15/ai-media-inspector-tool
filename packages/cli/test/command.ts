import { execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll } from 'vitest';

/* Runs the command on temporary folders. */

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
export const corpus = new URL('../../../vendor/ai-media-inspector/tests/corpus/', import.meta.url);

export let root: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'imprinta-'));
});

afterAll(() => rm(root, { recursive: true }));

/** A new folder with the given files: the path of a corpus image, or bytes. */
export async function folderWith(files: Record<string, string | Uint8Array>): Promise<string> {
  const folder = await mkdtemp(join(root, 'test-'));
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(folder, name)), { recursive: true });
    if (typeof content === 'string') await copyFile(new URL(content, corpus), join(folder, name));
    else await writeFile(join(folder, name), content);
  }
  return folder;
}

/** Code to load before the command, which then takes its output for a terminal of the given type. */
export const onTerminal = (type = 'xterm-256color'): string =>
  `process.stdout.isTTY = true; process.env.TERM = '${type}';`;

interface Run {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

export function imprinta(
  cwd: string,
  args: string[],
  { locale = { LC_ALL: 'en_US.UTF-8' } as Record<string, string>, atFirstLine = '', preload = '' } = {},
): Promise<Run> {
  return new Promise((resolve) => {
    // FORCE_COLOR must change nothing: the output goes to a pipe, unless a test pretends it is a terminal.
    // Without NO_COLOR, or Node warns on stderr that it ignores it.
    const options = { cwd, env: { ...process.env, FORCE_COLOR: '1', NO_COLOR: undefined, ...locale } };
    const code = atFirstLine === '' ? preload : runAtFirstLine(atFirstLine);
    const nodeArgs = code === '' ? [] : ['--import', `data:text/javascript,${encodeURIComponent(code)}`];
    const child = execFile(process.execPath, [...nodeArgs, cli, ...args], options, (_error, stdout, stderr) =>
      resolve({ code: child.exitCode, stdout, stderr }),
    );
  });
}

/**
 * Code to load before the command, which runs `code` inside the command the moment it prints its first
 * line. From the test, the same act could come after the Scan has ended.
 */
function runAtFirstLine(code: string): string {
  return `
    import fs from 'node:fs';
    const write = process.stdout.write;
    process.stdout.write = function (...args) {
      process.stdout.write = write;
      ${code}
      return write.apply(this, args);
    };
  `;
}
