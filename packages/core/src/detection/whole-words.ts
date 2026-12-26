/*
 * Finds the entries of a built-in list as whole words, in any letter case, as
 * the plugin's patterns do. The letter cases are written out, because the flag
 * `i` would also widen the classes of characters around the words, such as
 * `\p{L}`, which the plugin's patterns keep as they are. What those classes
 * hold depends on the Unicode version of the engine, as it does in PHP.
 */

/** Any one of the alternatives, given as the source of a pattern, not inside a longer word. */
export function wholeWords(...alternatives: readonly string[]): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
}

/** The source of a pattern for a literal text in any letter case. */
export function inAnyCase(text: string): string {
  return text.replace(/\./g, '\\.').replace(/\p{L}/gu, (letter) => {
    const lower = letter.toLowerCase();
    return `[${lower}${letter.toUpperCase()}${OTHER_FORMS[lower] ?? ''}]`;
  });
}

/** Characters outside ASCII that are the same letter to Unicode, whatever the case: the long s and the Kelvin sign. */
const OTHER_FORMS: Readonly<Record<string, string>> = { s: '\u017f', k: '\u212a' };

/** A matched text in one letter case, to look up the entry it stands for. */
export function foldCase(text: string): string {
  return text.toLowerCase().replaceAll('\u017f', 's');
}
