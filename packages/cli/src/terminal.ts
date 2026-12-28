import { once } from 'node:events';
import { printable } from '@imprinta/report';

/** Prints to stdout, and waits when its reader is slower than the Scan. */
export async function print(text: string): Promise<void> {
  if (text !== '' && !process.stdout.write(text)) await once(process.stdout, 'drain');
}

/** Three or more characters in a row that show nothing: white space, format characters, fillers and the blank Braille pattern. */
const BLANKS = /[\s\p{Cf}\p{Default_Ignorable_Code_Point}\u2800\u{1D159}]{3,}/gu;

/**
 * A path made safe to print in a row. It is not split, so that it can be copied
 * and searched for: the terminal breaks a long one and goes on from the first
 * column. Long blanks are shortened, visibly, so that they can neither push the
 * rest of a name there nor line it up like the tool's own rows. A name padded
 * with letters still gets there, with at most two spaces after what looks like a status.
 */
export function printablePath(path: string): string {
  return printable(path).replace(BLANKS, '[…]');
}
