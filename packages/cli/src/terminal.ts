/**
 * Untrusted text, such as a file name, made safe to print: control characters,
 * line separators and the characters that reorder text are replaced, so that it
 * can neither drive the terminal nor pass for another line.
 */
export function printable(text: string): string {
  return text.replace(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu, '\uFFFD');
}
