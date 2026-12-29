import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import http, { type RequestListener, type Server } from 'node:http';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { corpus, folderWith, imprinta, onTerminal, root } from './command.ts';

/* The images named by their address, served by this computer. No test uses the internet. */

const image = (name: string) => readFile(new URL(name, corpus));
const generated = await image('jpeg/xmp-generated.jpg');
const noMarker = await image('jpeg/no-metadata.jpg');
const online = await image('jpeg/remote-reference.jpg');
const gif = await image('other/gif.gif');
/** Over 50 MB once decompressed, and a few KB as it arrives. */
const bomb = gzipSync(Buffer.alloc(50_000_001));

const emptyGzips = Buffer.concat(Array<Buffer>(50_000).fill(gzipSync('')));

/** What the server was asked for, in any test: each asks for addresses of its own. */
const requests: { readonly url: string; readonly headers: http.IncomingHttpHeaders }[] = [];
const asked = (text: string) => requests.filter(({ url }) => url.includes(text));

const answer: RequestListener = (request, response) => {
  const url = request.url ?? '';
  requests.push({ url, headers: request.headers });
  const send = (type: string, body: Uint8Array | string, headers = {}) => response.writeHead(200, { 'Content-Type': type, ...headers }).end(body);
  const drip = (text: string) => {
    const timer = setInterval(() => request.socket.write(text), 20);
    request.socket.on('close', () => clearInterval(timer));
  };
  const [path, query = ''] = url.split('?', 2);
  switch (path) {
    case '/generated.jpg': return send('image/jpeg', generated);
    case '/plain.jpg': return send('IMAGE/JPEG; a=b', noMarker);
    case '/online.jpg': return send('image/jpeg', online);
    case '/exactly-50-mb': return send('image/png', Buffer.concat([generated, Buffer.alloc(50_000_000 - generated.length)]));
    // Told by the bytes, by what the site says, or by the name when it says nothing.
    case '/image-as-text': return send('text/plain', generated);
    case '/gif': return send('image/gif', gif);
    case '/unnamed.gif': return send('application/octet-stream', gif);
    case '/photo.jpg/unnamed': return send('application/octet-stream', gif);
    case '/text.jpg': return send('text/plain', 'not an image');
    case '/page.jpg': return send('Text/HTML; charset=utf-8', '<p>a page');
    case '/gzip.jpg': return send('image/jpeg', gzipSync(generated), { 'Content-Encoding': 'gzip' });
    case '/not-gzip.jpg': return send('image/jpeg', generated, { 'Content-Encoding': 'gzip' });
    case '/unknown-encoding.jpg': return send('image/jpeg', generated, { 'Content-Encoding': 'gzip, gzip' });
    case '/bomb.jpg': return send('image/jpeg', bomb, { 'Content-Encoding': 'gzip' });
    case '/to': return response.writeHead(302, { Location: Buffer.from(decodeURIComponent(query)).toString('latin1') }).end();
    case '/count': return response.writeHead(307, { Location: query === '0' ? '/generated.jpg' : `/count?${Number(query) - 1}` }).end();
    case '/status': return response.writeHead(Number(query)).end();
    case '/silent.jpg': return;
    case '/headers-for-ever.jpg':
      request.socket.write('HTTP/1.1 200 OK\r\n');
      return drip('X-More: 1\r\n');
    case '/huge-headers.jpg': return request.socket.write(`HTTP/1.1 200 OK\r\nX: ${'x'.repeat(20_000)}\r\n`);
    case '/slow.jpg':
      request.socket.write('HTTP/1.1 200 OK\r\nContent-Type: image/jpeg\r\n\r\n');
      return drip('x');
    case '/for-ever.jpg': {
      // The length it declares is false.
      request.socket.write('HTTP/1.1 200 OK\r\nContent-Type: image/jpeg\r\n\r\n');
      const more = () => {
        while (request.socket.writable && request.socket.write(Buffer.alloc(1_000_000)));
      };
      request.socket.on('drain', more).on('error', () => {});
      return more();
    }
    case '/empty-for-ever.jpg': {
      // Nothing once decompressed, however much arrives.
      response.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Encoding': 'gzip' });
      const more = () => {
        while (!response.destroyed && response.write(emptyGzips));
      };
      response.on('drain', more);
      return more();
    }
    case '/caf%C3%A9.jpg': return send('image/jpeg', generated);
    case '/cut.jpg':
      response.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': 1000 }).write('x');
      return setTimeout(() => request.socket.destroy(), 20);
    case '/upgrade.jpg': return request.socket.write('HTTP/1.1 101 Go\r\nConnection: upgrade\r\nUpgrade: x\r\n\r\n');
    case '/not-http.jpg': return request.socket.end('\u001b[2J not HTTP\r\n\r\n');
    default: return response.writeHead(404).end();
  }
};

const servers: Server[] = [];
/** Starts a server on this computer and gives its port. */
async function serve(server: Server): Promise<number> {
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return (server.address() as AddressInfo).port; // Of a port, not of a pipe.
}

let port: number;
let otherPort: number;
let site: string;

beforeAll(async () => {
  port = await serve(http.createServer(answer));
  otherPort = await serve(http.createServer(answer));
  site = `http://127.0.0.1:${port}`;
});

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
 * test's server and only this computer can be reached. `shorter` maps a limit to the time it lasts.
 */
function network({ shorter = {}, atAnswer = '' }: { shorter?: Record<number, number>; atAnswer?: string } = {}): Record<string, string> {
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
    globalThis.setTimeout = (work, time, ...rest) => later(work, shorter[time] ?? time, ...rest);
    channel.subscribe('http.client.response.finish', () => { ${atAnswer} });
  `;
  return { LC_ALL: 'en_US.UTF-8', NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(code)}` };
}

/** Why each address was not downloaded, or the status of its image. */
async function outcomes(addresses: string[], locale: Record<string, string> = network()): Promise<Record<string, string>> {
  const { stdout, stderr } = await imprinta(root, ['scan', '--json', ...addresses], { locale });
  if (stdout === '') throw new Error(stderr);
  const report: {
    files: { path: string; status: string }[];
    images_not_downloaded: { path: string; reason: string; http_status: number | null }[];
  } = JSON.parse(stdout);
  return Object.fromEntries([
    ...report.files.map(({ path, status }) => [path, status]),
    ...report.images_not_downloaded.map(({ path, reason, http_status: code }) => [path, code === null ? reason : `${reason} ${code}`]),
  ]);
}

/** Checks the outcome of each address: those of the test's server are written from their first slash. */
async function expectOutcomes(expected: Record<string, string>, locale?: Record<string, string>): Promise<void> {
  const whole = Object.fromEntries(Object.entries(expected).map(([address, outcome]) => [address.startsWith('/') ? site + address : address, outcome]));
  expect(await outcomes(Object.keys(whole), locale)).toEqual(whole);
}

test.concurrent('one address alone gives the details, with the note on served copies', async () => {
  const [plain, marked, remote] = await Promise.all([
    imprinta(root, ['scan', `${site}/plain.jpg?token=a%22b#top`]),
    imprinta(root, ['scan', `${site}/generated.jpg?details`], { locale: { LC_ALL: 'it_IT.UTF-8' } }),
    imprinta(root, ['scan', `${site}/online.jpg`]),
  ]);

  expect(plain).toEqual({
    code: 0,
    stderr: '',
    stdout: `\
Address                     ${site}/plain.jpg?token=a%22b
Status                      No marker found
                            This does not mean the image was made without AI:
                            metadata is often missing or removed.
IPTC (Digital Source Type)  None found
C2PA (Content Credentials)  None found
Signature                   No signature

What was read from an address is the copy that the site sends to its visitors.
It may have lost the metadata of the original, which is the file to check. So
“No marker found” says even less in such a copy: the original may have a marker
that the site removed.

Rules version: 1.2
`,
  });
  expect(asked('token')).toEqual([
    { url: '/plain.jpg?token=a%22b', headers: {
      host: `127.0.0.1:${port}`,
      connection: 'close',
      accept: '*/*',
      'accept-encoding': 'identity',
      'user-agent': expect.stringMatching(/^imprinta\/\d+\.\d+\.\d+$/),
    } },
  ]);
  expect(marked.code).toBe(1);
  expect(marked.stdout).toMatch(/^Indirizzo {19}http:.*\nStato {23}Generata con IA\n/);
  expect(marked.stdout).toContain(`

Ciò che è stato letto da un indirizzo è la copia che il sito invia a chi lo
visita. Può aver perso i metadati dell’originale, che è il file da controllare.

Versione delle regole: 1.2
`);
  // The address written in the file is shown, and not opened.
  expect(remote.stdout).toMatch(/This tool did not read them, because it\n +never opens an address written in a file\./);
  expect(remote.stdout).toContain('https://cai-manifests.example.com/manifests/');
});

test.concurrent('addresses, files and folders go in one list, and each address is read once', async () => {
  const folder = await folderWith({ 'photos/a.jpg': 'jpeg/xmp-edited.jpg', 'b.jpg': 'jpeg/xmp-generated.jpg' });
  const args = [`${site}/generated.jpg?list`, 'photos', `${site}/gone.jpg`, `HTTP://127.1:${port}/x/../generated.jpg?list#again`, `${site}/plain.jpg?list`, 'b.jpg'];

  const [text, italian, csv, json] = await Promise.all([
    imprinta(folder, ['scan', ...args]),
    imprinta(folder, ['scan', '--all', ...args], { locale: { LC_ALL: 'it_IT.UTF-8' } }),
    imprinta(folder, ['scan', '--csv', ...args]),
    imprinta(folder, ['scan', '--json', ...args]),
  ]);

  expect(text).toMatchObject({ code: 1, stderr: '' });
  expect(text.stdout.split('\n\n')[0]).toBe(`\
Generated with AI     ${site}/generated.jpg?list
Edited with AI        photos/a.jpg
Image not downloaded  ${site}/gone.jpg
                      There is nothing at this address. (Code 404)
Generated with AI     b.jpg`);
  expect(text.stdout).toMatch(/Total +4\n/);
  expect(text.stdout).toContain(`
Images that could not be downloaded, which are not counted: 1
What was read from an address is the copy that the site sends to its visitors.
It may have lost the metadata of the original, which is the file to check. So
“No marker found” says even less in such a copy: the original may have a marker
that the site removed.
“No marker found” never means the image is not AI.
`);
  expect(asked('/generated.jpg?list')).toHaveLength(4);

  expect(italian.stdout).toContain(`
Immagine non scaricata    ${site}/gone.jpg
                          A questo indirizzo non c’è nulla. (Codice 404)
Nessun marcatore trovato  ${site}/plain.jpg?list
`);

  const stderr = `Image not downloaded: ${site}/gone.jpg\n  There is nothing at this address. (Code 404)\n`;
  expect(csv).toMatchObject({ code: 1, stderr });
  expect(csv.stdout.split('\r\n').slice(1).map((line) => line.split(',', 2).join())).toEqual([
    `"${site}/generated.jpg?list","Generated with AI"`,
    '"photos/a.jpg","Edited with AI"',
    `"${site}/plain.jpg?list","No marker found"`,
    '"b.jpg","Generated with AI"',
    '',
  ]);
  expect(json).toMatchObject({ code: 1, stderr });
  expect(JSON.parse(json.stdout)).toMatchObject({
    files: [
      { path: `${site}/generated.jpg?list`, page: null, status: 'generated' },
      { path: 'photos/a.jpg', page: null },
      { path: `${site}/plain.jpg?list`, page: null },
      { path: 'b.jpg', page: null },
    ],
    images_not_downloaded: [{ path: `${site}/gone.jpg`, page: null, reason: 'not_found', http_status: 404 }],
    partial: false,
  });
});

test.concurrent('says why an image was not downloaded, and goes on', async () => {
  const [alone] = await Promise.all([
    imprinta(root, ['scan', `${site}/page.jpg`], { locale: { LC_ALL: 'it_IT.UTF-8' } }),
    expectOutcomes({
      '/status?403': 'refused 403',
      '/status?500': 'other_answer 500',
      '/status?204': 'other_answer 204',
      '/status?302': 'other_answer 302',
      '/page.jpg': 'web_page',
      '/text.jpg': 'not_an_image',
      '/photo.jpg/unnamed': 'not_an_image',
      '/cut.jpg': 'connection',
      '/huge-headers.jpg': 'bad_answer',
      '/upgrade.jpg': 'bad_answer',
      '/not-http.jpg': 'bad_answer',
      '/not-gzip.jpg': 'bad_answer',
      '/unknown-encoding.jpg': 'bad_answer',
      '/image-as-text': 'generated',
      '/gif': 'unsupported',
      '/unnamed.gif': 'unsupported',
      '/gzip.jpg': 'generated',
      'http://missing.example.com/': 'host_not_found',
      'http://127.0.0.1:1/': 'connection',
    }),
  ]);

  expect(alone).toEqual({
    code: 1,
    stderr: '',
    stdout: `\
Immagine non scaricata  ${site}/page.jpg
                        È l’indirizzo di una pagina web. Usa l’indirizzo di
                        un’immagine.
`,
  });
});

test.concurrent('stops at the limits, whatever the site declares', async () => {
  await Promise.all([
    expectOutcomes({
      '/exactly-50-mb': 'generated',
      '/for-ever.jpg': 'too_large',
      '/bomb.jpg': 'too_large',
      '/empty-for-ever.jpg': 'too_large',
      '/count?4': 'generated',
      '/count?5': 'too_many_redirects',
    }),
    expectOutcomes(
      { '/silent.jpg': 'no_answer', '/headers-for-ever.jpg': 'no_answer', 'http://hangs.example.com/': 'no_answer' },
      network({ shorter: { 30_000: 200 } }),
    ),
    expectOutcomes({ '/slow.jpg': 'too_slow' }, network({ shorter: { 120_000: 300 } })),
  ]);
});

test.concurrent('a private address is reached only when the person wrote it', async () => {
  const from = (base: string, to: string) => `${base}/to?${encodeURIComponent(to)}`;
  const image = `:${port}/generated.jpg?private`;
  const publicSite = `http://public.example.com:${port}`;
  const refused = [
    `http://private.example.com${image}`,
    `http://mixed.example.com${image}`,
    // A local site leads to itself and to public ones.
    ...[
      '127.0.0.2', '2130706434', '0x7f.2', '0177.0.0.2', '0.0.0.0', '10.0.0.1', '100.64.0.1', '169.254.169.254', '172.31.0.1', '192.168.0.1', '224.0.0.1', '255.255.255.255',
      '[::1]', '[::]', '[::ffff:127.0.0.1]', '[::127.0.0.1]', '[64:ff9b::127.0.0.1]', '[64:ff9b:1::1]', '[2002:7f00:1::]', '[2001:0:1::]', '[fe80::1]', '[fd00::1]', '[ff02::1]',
      'localhost', 'a.LOCALHOST.', 'printer', 'site.test', 'private.example.com', 'mixed.example.com',
    ].map((host) => from(site, `http://${host}${image}`)),
    // A public one never leads here, not even back.
    from(publicSite, `${site}/generated.jpg?private`),
    from(site, from(publicSite, `${site}/generated.jpg?private`)),
  ];
  const reached = [
    `http://site.test:${port}/generated.jpg`,
    from(site, `http://127.0.0.1:${otherPort}/generated.jpg`),
    from(site, `${publicSite}/generated.jpg`),
    from(site, '/café.jpg'),
    // The public IPv4 as a network with IPv6 only reaches it.
    from(site, `http://[64:ff9b::808:808]:${port}/generated.jpg`),
    from(publicSite, '//public.example.com.:' + port + '/generated.jpg'),
  ];
  const badRedirects = ['file:///etc/passwd', 'data:image/gif,x', 'http://a:b@public.example.com/', 'http://[', 'ftp://public.example.com/'].map((to) => from(site, to));

  expect(await outcomes([...refused, ...reached, ...badRedirects])).toEqual(
    Object.fromEntries([
      ...refused.map((address) => [address, 'private_address']),
      ...reached.map((address) => [address, 'generated']),
      ...badRedirects.map((address) => [address, 'bad_redirect']),
    ]),
  );
  expect(requests.filter(({ url }) => url === '/generated.jpg?private')).toEqual([]);
});

test.concurrent('refuses a certificate that is not valid', async () => {
  const folder = await folderWith({});
  await promisify(execFile)(
    'openssl',
    ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-subj', '/CN=other.example.com', '-keyout', 'key.pem', '-out', 'cert.pem', '-days', '2'],
    { cwd: folder },
  );
  const [key, cert] = await Promise.all([readFile(join(folder, 'key.pem')), readFile(join(folder, 'cert.pem'))]);
  const address = `https://127.0.0.1:${await serve(https.createServer({ key, cert }, answer))}/generated.jpg?tls`;

  const [unknown, other] = await Promise.all([
    outcomes([address], { NODE_TLS_REJECT_UNAUTHORIZED: '0' }),
    outcomes([address], { NODE_EXTRA_CA_CERTS: join(folder, 'cert.pem') }),
  ]);

  expect(unknown).toEqual({ [address]: 'certificate' });
  expect(other).toEqual({ [address]: 'certificate_other_site' });
  expect(asked('tls')).toEqual([]);
});

test.concurrent('a wrong address is a usage error before any request, and no password is repeated', async () => {
  const wrong = [
    'https://exa mple.com/\u001b[2J',
    'http://example.com:99999/',
    'https://user:secret@example.com/a.jpg',
    'https://secret@example.com/a.jpg',
    'https://user:sec/secret@example.com/a.jpg',
    'https://user:1@secret/secret@example.com/a.jpg',
    'https://user:secret%40example.com/a.jpg',
    'https:/user:secret@example.com/a.jpg',
    'ftp://user:secret@example.com/a.jpg',
    'https//user:secret@example.com/a.jpg',
    'https;//secret@example.com/a.jpg',
    '"https://user:secret%40example.com/a.jpg',
    'user:secret@example.com/a.jpg',
    `user:${'secret'.repeat(50)}@example.com/a.jpg`,
    'C:\\Users\\anna\\logo@2x.png',
    'photo@2x.jpg',
  ];
  const [scan, mark, option] = await Promise.all([
    imprinta(root, ['scan', `${site}/generated.jpg?usage`, ...wrong]),
    imprinta(root, ['mark', '--origin', 'edited', `${site}/generated.jpg?usage`, 'https://user:secret@example.com/a.jpg', 'https://user:1/secret@example.com/a.jpg']),
    imprinta(root, ['scan', '--url=https://user:secret@example.com/a.jpg']),
  ]);

  expect(scan).toMatchObject({ code: 2, stdout: '' });
  expect(scan.stderr.split('\n').slice(0, wrong.length)).toEqual([
    'Not a valid address: https://exa mple.com/\uFFFD[2J',
    'Not a valid address: http://example.com:…',
    'This address has a user name or a password, which this tool never sends: https://…@example.com/a.jpg',
    'This address has a user name or a password, which this tool never sends: https://…@example.com/a.jpg',
    'Not a valid address: https://…@example.com/a.jpg',
    'This address has a user name or a password, which this tool never sends: https://…@example.com/a.jpg',
    'Not a valid address: https://…@example.com/a.jpg',
    'Not found: https:/…@example.com/a.jpg',
    'Not found: ftp://…@example.com/a.jpg',
    'Not found: …@example.com/a.jpg',
    'Not found: …@example.com/a.jpg',
    'Not found: …@example.com/a.jpg',
    'Not found: …@example.com/a.jpg',
    'Not found: …@example.com/a.jpg',
    'Not found: C:\\Users\\anna\\logo@2x.png',
    'Not found: photo@2x.jpg',
  ]);
  expect(mark).toMatchObject({ code: 2, stdout: '' });
  expect(mark.stderr).toMatch(/^This is an address: http:.*\?usage\. Download the image first, then name the file\.\nThis is an address: https:\/\/…@example\.com\/a\.jpg\. /);
  expect(mark.stderr).not.toContain('secret');
  expect(option).toMatchObject({ code: 2, stdout: '', stderr: expect.stringMatching(/^Unknown option: --url=…\n/) });
  expect(asked('usage')).toEqual([]);
});

test.concurrent('Ctrl-C during a download ends it at once, with the partial Report', async () => {
  const args = ['scan', `${site}/generated.jpg?ctrl-c`, `${site}/slow.jpg`, `${site}/plain.jpg?ctrl-c`];
  const locale = network({ atAnswer: "if (++globalThis.answers === 2) process.kill(process.pid, 'SIGINT');" });
  const { code, stdout } = await imprinta(root, args, { locale, preload: `globalThis.answers = 0; ${onTerminal()}` });

  expect(code).toBe(130);
  expect(stdout).toMatch(/^\u001b\[1mGenerated with AI\u001b\[22m +http.*\n\nPartial report: .*\n\n[^]*Total +1\n/);
  expect(asked('/plain.jpg?ctrl-c')).toEqual([]);
});

test.concurrent('files and folders alone use no network, whatever the metadata names', async () => {
  const folder = await folderWith({ 'a.jpg': 'jpeg/remote-reference.jpg' });
  const preload = `
    import net from 'node:net';
    import dns from 'node:dns';
    import child from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    const refuse = () => { throw new Error('The network was used'); };
    net.Socket.prototype.connect = dns.lookup = child.spawn = refuse;
    syncBuiltinESMExports();
  `;

  expect(await imprinta(folder, ['scan', '.'], { preload })).toMatchObject({ code: 0, stderr: '' });
});
