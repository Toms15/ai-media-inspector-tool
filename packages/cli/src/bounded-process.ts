import { spawn, type ChildProcess } from 'node:child_process';

/** What the program gets for its environment: nothing of the person's, whose settings could turn its network on. */
const ENVIRONMENT: NodeJS.ProcessEnv =
  process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot } : { PATH: '/usr/bin:/bin', LC_ALL: 'C' };

/** Those still running, stopped also when the command ends halfway. */
const running = new Set<ChildProcess>();
process.on('exit', () => running.forEach(kill));

export interface Limits {
  /** Longest time it may run, in milliseconds. */
  readonly time: number;
  /** Most bytes it may print. */
  readonly output: number;
  readonly signal: AbortSignal;
}

/**
 * Runs an outside program, without a shell, in `folder`, and gives what it
 * prints. Null when it cannot start, goes over a limit, is stopped by the signal
 * or ends with anything but 0. Its errors are not read.
 */
export function run(program: string, args: readonly string[], folder: string, { time, output, signal }: Limits): Promise<string | null> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(null);
    let child;
    try {
      child = spawn(program, args, {
        cwd: folder,
        env: ENVIRONMENT,
        stdio: ['ignore', 'pipe', 'ignore'],
        // In a group of its own, so that what it starts, as a wrapper does, is stopped with it.
        detached: process.platform !== 'win32',
        windowsHide: true,
      });
    } catch {
      return resolve(null);
    }

    const { stdout } = child;
    const chunks: Buffer[] = [];
    let size = 0;
    let isStopped = false;
    const stop = () => {
      isStopped = true;
      kill(child);
      // Something that left the group could keep it open, and there would be no end.
      stdout.destroy();
    };
    const end = (code: number | null) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
      running.delete(child);
      resolve(code === 0 && !isStopped ? Buffer.concat(chunks).toString() : null);
    };

    running.add(child);
    const timer = setTimeout(stop, time);
    signal.addEventListener('abort', stop);
    stdout.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > output) stop();
      else chunks.push(chunk);
    });
    child.on('error', () => end(null));
    child.on('close', end);
  });
}

function kill(child: ChildProcess): void {
  try {
    if (process.platform !== 'win32' && child.pid !== undefined) process.kill(-child.pid, 'SIGKILL');
    else child.kill('SIGKILL');
  } catch {
    // It has already ended.
  }
}
