#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { languageOf, TEXTS } from '@ai-media-inspector/report';
import { lookUp } from './files.ts';
import { scan } from './scan.ts';
import { printable } from './terminal.ts';

/** The exit codes. 0 never means "no AI". */
const EXIT = {
  nothingToLookAt: 0,
  needsALook: 1,
  usageError: 2,
  /** As a shell reports a command ended by SIGINT. */
  interrupted: 130,
  /** As a shell reports a command ended by SIGPIPE: the Report had no reader. */
  outputClosed: 141,
} as const;

/** A second Ctrl-C sooner than this, in milliseconds, is taken for the first one. */
const REPEATED_SIGNAL = 1000;

// An empty variable counts as unset, by POSIX. Intl stops at the first one that exists.
const { LC_ALL, LC_MESSAGES, LANG } = process.env;
const locale = LC_ALL || LC_MESSAGES || LANG || Intl.DateTimeFormat().resolvedOptions().locale;
const texts = TEXTS[languageOf(locale)];

/** Runs the command and gives its exit code. */
async function main(args: string[]): Promise<number> {
  // Not strict: parseArgs would word its errors in English only.
  const { values, positionals, tokens } = parseArgs({
    args,
    options: { all: { type: 'boolean' } },
    allowPositionals: true,
    strict: false,
    tokens: true,
  });
  for (const token of tokens) {
    if (token.kind !== 'option' || (token.name === 'all' && token.value === undefined)) continue;
    const value = token.value === undefined ? '' : `=${token.value}`;
    return usageError(texts.command.unknownOption(token.rawName + value));
  }

  const [command, ...paths] = positionals;
  if (command !== 'scan' || paths.length === 0) return usageError();

  // Every path is checked before any file is read, so that a mistyped one is
  // not missed at the end of a long Scan.
  const named = await Promise.all(paths.map(lookUp));
  const mistakes = named.flatMap(({ path, kind }) => {
    if (kind === 'missing') return [texts.command.notFound(path)];
    return kind === 'other' ? [texts.command.notFileOrFolder(path)] : [];
  });
  if (mistakes.length > 0) return usageError(...mistakes);

  const outcome = await scan(named, { texts, all: values.all === true, signal: interruption() });
  if (outcome.isPartial) return EXIT.interrupted;
  return outcome.needsALook ? EXIT.needsALook : EXIT.nothingToLookAt;
}

/**
 * Aborted by Ctrl-C, so that the Scan ends after the current file with a
 * partial Report. Pressing it again later quits at once. The delay is there
 * because npx passes on the signal the terminal has already sent to the
 * command, which gets two for one Ctrl-C.
 */
function interruption(): AbortSignal {
  const controller = new AbortController();
  let first: number | undefined;
  process.on('SIGINT', () => {
    first ??= performance.now();
    if (performance.now() - first > REPEATED_SIGNAL) process.exit(EXIT.interrupted);
    controller.abort();
  });
  return controller.signal;
}

function usageError(...messages: string[]): number {
  for (const message of messages) console.error(printable(message));
  console.error(texts.command.usage);
  return EXIT.usageError;
}

// The reader of the Report is gone, as after `aimi scan photos | head`, or the disk is full.
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EPIPE') console.error(printable(error.message));
  process.exit(EXIT.outputClosed);
});

process.exitCode = await main(process.argv.slice(2));
