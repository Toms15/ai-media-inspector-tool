/** Most columns a line takes, and the fewest a narrow terminal can bring it down to. */
const MAX_WIDTH = 80;
const MIN_WIDTH = 40;

/**
 * `text` in lines that fit the terminal, or 80 columns: the first after `indent`,
 * the others after `nextIndent`. In a terminal of MIN_WIDTH columns or more no
 * line is left for it to break: it would go on from the first column, where text
 * of a file could pass for a line of the Report. A narrower one still does.
 * Lines of spaces only are left out, so that no text stands apart from its label.
 */
export function wrap(text: string, indent = '', nextIndent = indent): string[] {
  const width = Math.max(Math.min(process.stdout.columns ?? MAX_WIDTH, MAX_WIDTH), MIN_WIDTH);
  // The same for every line, so that what is left of one fits after the longer indent.
  const available = width - Math.max(indent.length, nextIndent.length);
  const lines: string[] = [];
  let start = indent;
  let line = '';
  let columns = 0;
  for (const character of text) {
    line += character;
    columns += columnsOf(character);
    // Twice when the first cut only takes spaces away.
    while (columns > available) {
      // After the last space or, in a word longer than a line, after a slash that is not too far back.
      const slash = line.lastIndexOf('/', line.length - 2) + 1;
      const end = line.lastIndexOf(' ') + 1 || (slash > line.length / 2 ? slash : line.length - character.length);
      const cut = line.slice(0, end).trimEnd();
      if (cut !== '') {
        lines.push(start + cut);
        start = nextIndent;
      }
      line = line.slice(end);
      columns = [...line].reduce((sum, rest) => sum + columnsOf(rest), 0);
    }
  }
  return line.trim() === '' && lines.length > 0 ? lines : [...lines, start + line];
}

/** The most columns a character takes: 2 for all those that some terminal draws wide, such as Chinese and emoji. */
function columnsOf(character: string): number {
  const code = character.codePointAt(0) ?? 0;
  return code < 0x1100 || (code >= 0x2000 && code < 0x2100) ? 1 : 2;
}
