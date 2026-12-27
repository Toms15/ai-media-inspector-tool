#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { DETECTOR_VERSION } from '@imprinta/core';
import { languageOf, printable, TEXTS, TOOL_NAME } from '@imprinta/report';
import { lookUp } from './files.ts';
import { csvFormat, detailsFormat, jsonFormat, textFormat, type Format } from './formats.ts';
import { scan } from './scan.ts';
import { print } from './terminal.ts';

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

/** The options, none of which takes a value. */
const OPTIONS = {
  all: { type: 'boolean' },
  json: { type: 'boolean' },
  csv: { type: 'boolean' },
  help: { type: 'boolean' },
  version: { type: 'boolean' },
} as const;

/** Runs the command and gives its exit code. */
async function main(args: string[]): Promise<number> {
  // Not strict: parseArgs would word its errors in English only.
  const { values, positionals, tokens } = parseArgs({
    args,
    options: OPTIONS,
    allowPositionals: true,
    strict: false,
    tokens: true,
  });
  for (const token of tokens) {
    if (token.kind !== 'option' || (Object.hasOwn(OPTIONS, token.name) && token.value === undefined)) continue;
    const value = token.value === undefined ? '' : `=${token.value}`;
    return usageError(texts.command.unknownOption(token.rawName + value));
  }

  if (values.help === true) {
    await print(`${TOOL_NAME}\n\n${texts.command.usage}\n\n${texts.command.help}\n\n${texts.noMarkerWarning}\n`);
    return EXIT.nothingToLookAt;
  }
  if (values.version === true) {
    await print(`${DETECTOR_VERSION}\n`);
    return EXIT.nothingToLookAt;
  }
  if (values.json === true && values.csv === true) return usageError(texts.command.jsonOrCsv);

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

  let format: Format;
  if (values.json === true) format = jsonFormat(texts);
  else if (values.csv === true) format = csvFormat(texts);
  // By what was named, never by what is found: a folder gives the same Report whatever it holds.
  else if (named.length === 1 && named[0]?.kind === 'file') format = detailsFormat(texts);
  else format = textFormat(texts, values.all === true);

  const outcome = await scan(named, format, interruption());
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

// The reader of the Report is gone, as after `imprinta scan photos | head`, or the disk is full.
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EPIPE') console.error(printable(error.message));
  process.exit(EXIT.outputClosed);
});

process.exitCode = await main(process.argv.slice(2));
