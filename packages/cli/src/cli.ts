#!/usr/bin/env node
import { openAsBlob } from 'node:fs';
import { stat } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { detect } from '@ai-media-inspector/core';
import { printable } from './terminal.ts';

const USAGE = 'Usage: aimi scan <file>';

/** Runs the command and gives its exit code. */
async function main(args: string[]): Promise<number> {
  let positionals: string[];
  try {
    ({ positionals } = parseArgs({ args, allowPositionals: true }));
  } catch (error) {
    return usageError(messageOf(error));
  }

  const [command, path, ...rest] = positionals;
  if (command !== 'scan' || path === undefined || rest.length > 0) return usageError();

  let file: Blob;
  try {
    // Opening a pipe or a device could wait forever.
    if (!(await stat(path)).isFile()) return usageError(`Not a file: ${path}`);
    file = await openAsBlob(path);
  } catch (error) {
    return usageError(messageOf(error));
  }

  const { status, error, error_reason: reason } = await detect(file);
  const problem = error === null ? '' : ` (${error}: ${reason})`;
  console.log(`${printable(path)}: ${status}${problem}`);
  return 0;
}

function usageError(message?: string): number {
  if (message !== undefined) console.error(printable(message));
  console.error(USAGE);
  return 2;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

process.exitCode = await main(process.argv.slice(2));
