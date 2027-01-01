import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll } from 'vitest';

/* The servers of the tests, all on this computer, and a pretended network that leads to them. */

const servers: Server[] = [];
/** Starts a server on this computer and gives its port. */
export async function serve(server: Server): Promise<number> {
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return (server.address() as AddressInfo).port; // Of a port, not of a pipe.
}

afterAll(() => {
  for (const server of servers) {
    server.closeAllConnections();
    server.close();
  }
});

/** The names the pretended network knows. 8.8.8.8 stands for any public address. */
const NAMES = {
  'public.example.com': ['8.8.8.8'],
  'private.example.com': ['127.0.0.1'],
  'mixed.example.com': ['8.8.8.8', '127.0.0.1'],
  'site.test': ['127.0.0.1'],
  'hangs.example.com': null,
};

/**
 * Loaded by the command and by the process that looks names up: a network where 8.8.8.8 is the
 * test's server and only this computer can be reached. `shorter` maps a limit to the time it lasts:
 * only for a run where nothing has to end within it, or a busy computer makes the test fail. For the
 * others, `silent` is how the paths that get no answer start: their wait ends as soon as they are asked for.
 */
export function network({ shorter = {}, silent = null, atAnswer = '' }: { shorter?: Record<number, number>; silent?: string | null; atAnswer?: string } = {}): Record<string, string> {
  const code = `
    import dns from 'node:dns';
    import http from 'node:http';
    import channel from 'node:diagnostics_channel';
    const names = ${JSON.stringify(NAMES)};
    dns.lookup = (host, options, callback) => {
      // Looked up again to connect, a name could lead somewhere else.
      if (process.argv[1]?.endsWith('cli.ts')) throw new Error('Looked up twice');
      const found = names[host];
      if (found === null) setInterval(() => {}, 1000);
      else if (found) callback(null, found.map((address) => ({ address, family: 4 })));
      else callback(Object.assign(new Error('?'), { code: 'ENOTFOUND' }));
    };
    const connect = http.Agent.prototype.createConnection;
    http.Agent.prototype.createConnection = function (options, ...rest) {
      const reach = (address) => {
        if (!['8.8.8.8', '64:ff9b::808:808', '127.0.0.1'].includes(address)) throw new Error('Connected to ' + address);
        return '127.0.0.1';
      };
      const lookup = (host, how, callback) =>
        options.lookup(host, how, (error, found) => callback(error, found.map(({ address }) => ({ address: reach(address), family: 4 }))));
      const isAddress = /^[\\d.]+$|:/.test(options.host);
      return connect.call(this, { ...options, lookup, host: isAddress ? reach(options.host) : options.host }, ...rest);
    };
    const later = globalThis.setTimeout;
    const shorter = ${JSON.stringify(shorter)};
    const silent = ${JSON.stringify(silent)};
    let endWait;
    globalThis.setTimeout = (work, time, ...rest) => {
      if (time === 30_000) endWait = work;
      return later(work, shorter[time] ?? time, ...rest);
    };
    channel.subscribe('http.client.request.start', ({ request }) => {
      if (silent !== null && request.path.startsWith(silent)) later(endWait, 0);
    });
    channel.subscribe('http.client.response.finish', ({ request }) => { ${atAnswer} });
  `;
  return { LC_ALL: 'en_US.UTF-8', NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(code)}` };
}
