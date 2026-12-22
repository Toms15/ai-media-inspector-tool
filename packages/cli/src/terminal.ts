import { once } from 'node:events';

/** Prints lines to stdout, and waits when its reader is slower than the Scan. */
export async function print(lines: string): Promise<void> {
  if (!process.stdout.write(`${lines}\n`)) await once(process.stdout, 'drain');
}
