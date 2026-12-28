import { once } from 'node:events';
import { printable } from '@imprinta/report';

/** Prints to stdout, and waits when its reader is slower than the Scan. */
export async function print(text: string): Promise<void> {
  if (text !== '' && !process.stdout.write(text)) await once(process.stdout, 'drain');
}

/**
 * A label of ours filled up to `width` columns, in bold on a terminal. A path never
 * is, since its control characters are replaced: a row forged by a long file name can
 * be told from a real one. By hand because `styleText` obeys FORCE_COLOR in a pipe too.
 */
export function ownLabel(label: string, width: number): string {
  const isBold = process.stdout.isTTY && process.env.TERM !== 'dumb';
  return (isBold ? `\x1b[1m${label}\x1b[22m` : label) + ' '.repeat(width - label.length);
}

/** What shows nothing: white space, format characters, fillers, and the blank Braille pattern, musical notehead and Egyptian signs. */
const BLANK = String.raw`[\s\p{Cf}\p{Default_Ignorable_Code_Point}\u2800\u{1D159}\u{13441}\u{13442}]`;
/** Some characters are both blanks and marks. Apart here, so that there is one way to match and the time stays linear. */
const MARKS = String.raw`[\p{M}--${BLANK}]*`;
/** Three or more blanks in a row, also with combining marks on them. The marks do not count: an emoji keycap ends with one. */
const BLANKS = new RegExp(`${BLANK}(?:${MARKS}${BLANK}){2,}${MARKS}`, 'gv');

/**
 * A path made safe to print in a row. It is not split, so that it can be copied
 * and searched for: the terminal breaks a long one and goes on from the first
 * column. Long blanks are shortened, visibly, so that they can neither push the
 * rest of a name there nor line it up like the tool's own rows. A name padded
 * with letters still gets there, with at most two spaces after what looks like a status,
 * but never in bold as `ownLabel` is.
 */
export function printablePath(path: string): string {
  return printable(path).replace(BLANKS, '[…]');
}
