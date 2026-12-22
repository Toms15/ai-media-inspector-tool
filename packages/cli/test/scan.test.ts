import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const generatedImage = new URL(
  '../../../vendor/ai-media-inspector/tests/corpus/jpeg/xmp-generated.jpg',
  import.meta.url,
);

let folder: string;

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'aimi-'));
});

afterAll(() => rm(folder, { recursive: true }));

function aimi(...args: string[]): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = execFile(process.execPath, [cli, ...args], { cwd: folder }, (_error, stdout, stderr) =>
      resolve({ code: child.exitCode, stdout, stderr }),
    );
  });
}

test.concurrent('scan prints the Detected status of one file, whatever its name', async () => {
  // The extension is wrong, and the name would clear the screen and fake a line.
  await copyFile(generatedImage, join(folder, 'a\u001b[2J\nb.jpg: no_marker\u202e.png'));

  expect(await aimi('scan', 'a\u001b[2J\nb.jpg: no_marker\u202e.png')).toEqual({
    code: 0,
    stdout: 'a\uFFFD[2J\uFFFDb.jpg: no_marker\uFFFD.png: generated\n',
    stderr: '',
  });
});

test.concurrent('a file that cannot be opened is a usage error, printed without control characters', async () => {
  const { code, stdout, stderr } = await aimi('scan', 'missing\u001b[2J.jpg');

  expect({ code, stdout }).toEqual({ code: 2, stdout: '' });
  expect(stderr).toContain('missing\uFFFD[2J.jpg');
  expect(stderr).not.toContain('\u001b');
});
