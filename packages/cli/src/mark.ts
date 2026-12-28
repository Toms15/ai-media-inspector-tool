import type { Declaration } from '@imprinta/core';
import type { Texts } from '@imprinta/report';
import { markFile, type FileOutcome } from './marked-file.ts';
import { ownLabel, print, printablePath } from './terminal.ts';
import { wrap } from './wrap.ts';

/** Marks the files one at a time and prints what came of each. A refusal does not stop the others: true when there was none. */
export async function markFiles(
  paths: Iterable<string>,
  declaration: Declaration,
  inPlace: boolean,
  texts: Texts,
): Promise<boolean> {
  let isDone = true;
  for (const path of paths) {
    const outcome = await markFile(path, declaration, inPlace);
    if (outcome.outcome === 'refused') isDone = false;
    await print(describe(path, outcome, texts.marking));
  }
  return isDone;
}

/** The outcome and the file's path, then what there is to say about it, indented so that no file name can pass for it. */
function describe(path: string, outcome: FileOutcome, texts: Texts['marking']): string {
  const width = Math.max(...Object.values(texts.outcomes).map((label) => label.length)) + 2;
  const indent = ' '.repeat(width);
  // Text from outside goes further in when it takes more lines, where no line of ours starts.
  const lines = wrap(note(outcome, texts), indent, `${indent}  `);
  return [ownLabel(texts.outcomes[outcome.outcome], width) + printablePath(path), ...lines, ''].join('\n');
}

function note(outcome: FileOutcome, texts: Texts['marking']): string {
  if (outcome.outcome === 'unchanged') return texts.nothingToWrite;
  if (outcome.outcome === 'marked') return outcome.copy === null ? texts.inPlace : texts.copy(printablePath(outcome.copy));
  return texts.refusals[outcome.reason](printablePath(outcome.existing ?? ''));
}
