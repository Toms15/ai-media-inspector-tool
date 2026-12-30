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

export interface Answer {
  /** The exit code. Null when it did not end by itself: it could not start, went over a limit, was stopped or crashed. */
  readonly code: number | null;
  readonly output: string;
}

/**
 * Runs an outside program, without a shell, in `folder`, and gives how it ended
 * and what it printed. Its errors are not read. Nothing it started is left
 * behind, unless it left its group.
 */
export function run(program: string, args: readonly string[], folder: string, { time, output, signal }: Limits): Promise<Answer> {
  return new Promise((resolve) => {
    const notStarted: Answer = { code: null, output: '' };
    if (signal.aborted) return resolve(notStarted);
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
      return resolve(notStarted);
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
      resolve({ code: isStopped ? null : code, output: Buffer.concat(chunks).toString() });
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
    child.on('exit', () => killLeftBehind(child));
    child.on('close', end);
  });
}

/** Stops a program and its group. Not once it has ended: its number could be another's by then. */
function kill(child: ChildProcess): void {
  if (child.exitCode !== null || child.signalCode !== null) return;
  try {
    if (process.platform !== 'win32' && child.pid !== undefined) process.kill(-child.pid, 'SIGKILL');
    else child.kill('SIGKILL');
  } catch {
    // It has already ended.
  }
}

/**
 * Stops what a program that has just ended left in its group, as a wrapper can.
 * While something of the group is alive the system gives its number to nobody
 * else. If nothing is, the number is free only since Node collected the
 * program, right before this call: called later, it could hit a stranger. And
 * when a process has that number already, it is not ours: nothing is stopped.
 */
function killLeftBehind({ pid }: ChildProcess): void {
  if (process.platform === 'win32' || pid === undefined) return;
  try {
    process.kill(pid, 0);
    return;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') return;
  }
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    // Nothing was left.
  }
}
