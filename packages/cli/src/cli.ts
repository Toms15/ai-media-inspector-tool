#!/usr/bin/env node
import { constants } from 'node:os';
import { parseArgs } from 'node:util';
import { DETECTOR_VERSION, isAiSystemName } from '@imprinta/core';
import { languageOf, printable, TEXTS, TOOL_NAME } from '@imprinta/report';
import { isAddress, lookUpAddress, withoutPassword } from './addresses.ts';
import { C2patool, type NoC2patool } from './c2patool.ts';
import { lookUp, type NamedPath } from './files.ts';
import { addressFormat, csvFormat, detailsFormat, jsonFormat, textFormat, type Format } from './formats.ts';
import { markFiles } from './mark.ts';
import { scan } from './scan.ts';
import { print, printablePath } from './terminal.ts';

/** The exit codes. 0 never means "no AI". */
const EXIT = {
  /** Of a Scan, nothing to look at. Of Marker writing, every file marked or already so. */
  done: 0,
  /** Of a Scan, something needs a look. Of Marker writing, a file was refused. */
  notDone: 1,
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

const COMMON_OPTIONS = { help: { type: 'boolean' }, version: { type: 'boolean' } } as const;
const SCAN_OPTIONS = {
  all: { type: 'boolean' },
  json: { type: 'boolean' },
  csv: { type: 'boolean' },
  'verify-signatures': { type: 'boolean' },
  c2patool: { type: 'string' },
} as const;
const MARK_OPTIONS = {
  origin: { type: 'string' },
  'ai-system': { type: 'string' },
  'in-place': { type: 'boolean' },
} as const;
const OPTIONS = { ...COMMON_OPTIONS, ...SCAN_OPTIONS, ...MARK_OPTIONS } as const;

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
  const [command, ...paths] = positionals;
  // Without a command, only what no command has is unknown.
  const known = command === 'scan' ? { ...COMMON_OPTIONS, ...SCAN_OPTIONS } : command === 'mark' ? { ...COMMON_OPTIONS, ...MARK_OPTIONS } : OPTIONS;
  for (const token of tokens) {
    if (token.kind !== 'option') continue;
    const { name, rawName, value, inlineValue } = token;
    const takesValue = Object.hasOwn(OPTIONS, name) && OPTIONS[name as keyof typeof OPTIONS].type === 'string'; // Just checked.
    if (!Object.hasOwn(known, name) || (!takesValue && value !== undefined)) {
      // Its value could be a password, or an address with one.
      return usageError(texts.command.unknownOption(withoutPassword(rawName) + (inlineValue ? '=…' : '')));
    }
    // An option after it is not its value: `--ai-system --in-place` would write that name in the file.
    if (takesValue && (value === undefined || (!inlineValue && value.startsWith('-')))) {
      return usageError(texts.command.missingValue(rawName));
    }
  }

  if (values.help === true) {
    await print(`${TOOL_NAME}\n\n${texts.command.usage}\n\n${texts.command.help}\n\n${texts.noMarkerWarning}\n`);
    return EXIT.done;
  }
  if (values.version === true) {
    await print(`${DETECTOR_VERSION}\n`);
    return EXIT.done;
  }
  if (values.json === true && values.csv === true) return usageError(texts.command.jsonOrCsv);
  const verifies = values['verify-signatures'] === true;
  // Without strict, an option that takes a value may have none: refused above.
  const program = values.c2patool?.toString() ?? null;
  if (program === '') return usageError(texts.command.missingValue('--c2patool'));
  if (program !== null && !verifies) return usageError(texts.command.c2patool.withoutVerify);

  if ((command !== 'scan' && command !== 'mark') || paths.length === 0) return usageError();

  // Every path and address is checked before any file is read, so that a mistyped
  // one is not missed at the end of a long Scan, and before any is written or requested.
  const named = await Promise.all(paths.map((path) => (isAddress(path) ? lookUpAddress(path) : lookUp(path))));
  const addresses = named.filter(({ kind }) => kind === 'address' || kind === 'bad_address' || kind === 'credentials');
  if (command === 'mark' && addresses.length > 0) {
    return usageError(...paths.filter(isAddress).map((path) => texts.command.noAddresses(withoutPassword(path))));
  }
  const mistakes = named.flatMap(({ path, kind }) => {
    // It may be a mistyped address.
    if (kind === 'missing') return [texts.command.notFound(withoutPassword(path))];
    if (kind === 'bad_address') return [texts.command.badAddress(path)];
    if (kind === 'credentials') return [texts.command.credentials(path)];
    return kind === 'other' ? [texts.command.notFileOrFolder(path)] : [];
  });
  if (mistakes.length > 0) return usageError(...mistakes);

  if (command === 'mark') {
    // Without strict, an option that takes a value may have none: refused above.
    return runMark(named, String(values.origin ?? ''), values['ai-system']?.toString(), values['in-place'] === true);
  }

  const signal = interruption();
  let c2patool: C2patool | null = null;
  if (verifies) {
    exitOnOtherSignals();
    const opened = await C2patool.open(program, signal);
    if (signal.aborted) return EXIT.interrupted;
    if (!(opened instanceof C2patool)) return usageError(...noC2patool(opened));
    c2patool = opened;
  }
  const verifier = c2patool?.version ?? null;

  let format: Format;
  if (values.json === true) format = jsonFormat(texts, verifier);
  else if (values.csv === true) format = csvFormat(texts);
  // By what was named, never by what is found: a folder gives the same Report whatever it holds.
  // Only the site can tell whether an address is that of an image or of a page.
  else if (named.length === 1 && named[0]?.kind === 'address') format = addressFormat(texts, values.all === true, verifier);
  else if (named.length === 1 && named[0]?.kind !== 'folder') format = detailsFormat(texts, verifier);
  else format = textFormat(texts, values.all === true, addresses.length > 0, verifier);

  const outcome = await scan(named, format, c2patool, signal);
  if (outcome.isPartial) return EXIT.interrupted;
  return outcome.needsALook ? EXIT.notDone : EXIT.done;
}

/** Marks the named files. Nothing is written unless the whole command makes sense. */
async function runMark(
  named: readonly NamedPath[],
  origin: string,
  aiSystem: string | undefined,
  inPlace: boolean,
): Promise<number> {
  const folders = named.filter(({ kind }) => kind === 'folder');
  if (folders.length > 0) return usageError(...folders.map(({ path }) => texts.command.noFolders(path)));
  if (origin !== 'generated' && origin !== 'edited') return usageError(texts.command.originNeeded);
  if (aiSystem !== undefined && !isAiSystemName(aiSystem)) return usageError(texts.command.badAiSystem);

  // Stops at once: what was being written is removed on exit, and each file changes in one step.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.on(signal, () => {
      console.error(texts.marking.interrupted);
      exitBy(signal);
    });
  }

  // A file named twice is marked once.
  const paths = new Map<string, string>();
  for (const { path, key } of named) if (!paths.has(key)) paths.set(key, path);
  const isDone = await markFiles(paths.values(), { origin, aiSystem: aiSystem ?? null }, inPlace, texts);
  return isDone ? EXIT.done : EXIT.notDone;
}

/**
 * Aborted by Ctrl-C, so that the Scan ends after the current file, or in the
 * middle of a download, with a partial Report. Pressing it again later quits at
 * once. The delay is there because npx passes on the signal the terminal has
 * already sent to the command, which gets two for one Ctrl-C.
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

/** Ends the command so that c2patool is stopped and the temporary files are removed, which a signal alone would not do. */
function exitOnOtherSignals(): void {
  for (const signal of ['SIGTERM', 'SIGHUP'] as const) process.on(signal, () => exitBy(signal));
}

function exitBy(signal: 'SIGINT' | 'SIGTERM' | 'SIGHUP'): never {
  process.exit(128 + constants.signals[signal]);
}

function noC2patool({ problem, path }: NoC2patool): string[] {
  const { c2patool, notFound } = texts.command;
  if (path === null) return [c2patool.notInstalled, c2patool.install];
  if (problem === 'no_temporary_folder' || problem === 'full_temporary_folder') return [c2patool[problem](path)];
  return [problem === 'not_found' ? notFound(path) : c2patool[problem](path), c2patool.install];
}

function usageError(...messages: string[]): number {
  for (const message of messages) console.error(printablePath(message));
  console.error(texts.command.usage);
  return EXIT.usageError;
}

// The reader of the Report is gone, as after `imprinta scan photos | head`, or the disk is full.
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EPIPE') console.error(printable(error.message));
  process.exit(EXIT.outputClosed);
});

process.exitCode = await main(process.argv.slice(2));
