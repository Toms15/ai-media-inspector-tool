/** One of the versions of an image that a `srcset` lists. */
export interface Candidate {
  /** Its address, as written. */
  readonly text: string;
  /** In pixels, when it is declared. */
  readonly width: number | null;
  /** For how many pixels of the screen each pixel of the page is: 1 when nothing is declared. */
  readonly density: number;
}

const SPACE = /[\t\n\f\r ]/;
/** The valid numbers of the HTML standard. */
const WHOLE = /^\d+$/;
const DECIMAL = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i;

/**
 * The versions in a `srcset`, by the HTML standard's rules for parsing one. They
 * come one at a time, since a hostile page can list millions. One whose
 * description is wrong is left out, as browsers do.
 */
export function* candidatesOf(srcset: string): Generator<Candidate> {
  let at = 0;
  const skip = (isSkipped: (character: string) => boolean) => {
    while (at < srcset.length && isSkipped(srcset.charAt(at))) at++;
  };

  for (;;) {
    skip((character) => character === ',' || SPACE.test(character));
    if (at === srcset.length) return;

    const start = at;
    skip((character) => !SPACE.test(character));
    let end = at;
    // A comma inside an address belongs to it, one at its end closes the candidate.
    while (srcset.charAt(end - 1) === ',') end--;
    const text = srcset.slice(start, end);
    if (end < at) {
      yield { text, width: null, density: 1 };
      continue;
    }

    // Up to the next comma that is not between brackets.
    const descriptionStart = at;
    let isInBrackets = false;
    skip((character) => {
      if (character === '(') isInBrackets = true;
      else if (character === ')') isInBrackets = false;
      return character !== ',' || isInBrackets;
    });
    const size = sizeOf(srcset.slice(descriptionStart, at));
    if (size !== null) yield { text, ...size };
  }
}

/** What the description of a candidate declares, or null when it is not valid. */
function sizeOf(description: string): Omit<Candidate, 'text'> | null {
  // At most a width and a height are valid together, so no more parts than these are ever looked at.
  const parts = description.split(/[\t\n\f\r ]+/, 5).filter((part) => part !== '');
  let width: number | null = null;
  let density: number | null = null;
  let height: number | null = null;
  if (parts.length > 2) return null;
  for (const part of parts) {
    const number = part.slice(0, -1);
    const value = Number(number);
    if (part.endsWith('w') && WHOLE.test(number) && value > 0 && width === null && density === null) width = value;
    else if (part.endsWith('x') && DECIMAL.test(number) && value >= 0 && width === null && density === null && height === null) density = value;
    else if (part.endsWith('h') && WHOLE.test(number) && value > 0 && height === null && density === null) height = value;
    else return null;
  }
  // A height alone is not valid.
  if (height !== null && width === null) return null;
  return { width, density: density ?? 1 };
}
