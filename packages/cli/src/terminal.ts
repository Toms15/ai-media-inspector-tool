import { once } from 'node:events';

/** Prints to stdout, and waits when its reader is slower than the Scan. */
export async function print(text: string): Promise<void> {
  if (text !== '' && !process.stdout.write(text)) await once(process.stdout, 'drain');
}
