import { once } from 'node:events';

/**
 * Untrusted text, such as a file name, made safe to print: control characters,
 * line separators and the characters that reorder text are replaced, so that it
 * can neither drive the terminal nor pass for another line.
 */
export function printable(text: string): string {
  return text.replace(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu, '\uFFFD');
}

/** Prints lines to stdout, and waits when its reader is slower than the Scan. */
export async function print(lines: string): Promise<void> {
  if (!process.stdout.write(`${lines}\n`)) await once(process.stdout, 'drain');
}
