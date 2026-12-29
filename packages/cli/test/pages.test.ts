import { readFile } from 'node:fs/promises';
import http, { type RequestListener } from 'node:http';
import { gzipSync } from 'node:zlib';
import { beforeAll, expect, test } from 'vitest';
import { corpus, folderWith, imprinta, onTerminal, root } from './command.ts';
import { network, serve } from './network.ts';

/* The images of a web page, served by this computer. No test uses the internet. */

const generated = await readFile(new URL('jpeg/xmp-generated.jpg', corpus));
const noMarker = await readFile(new URL('jpeg/no-metadata.jpg', corpus));

/** The HTML of each page, by its path. Any `/name.jpg` is an image, generated with AI if its name says so. */
const pages: Record<string, string | Buffer> = {};
const requests: string[] = [];

const answer: RequestListener = (request, response) => {
  const url = request.url ?? '';
  requests.push(url);
  const [path = '', query = ''] = url.split('?', 2);
  const page = pages[path];
  if (page !== undefined) {
    const type = { latin2: 'text/html; charset=ISO-8859-2', gzip: 'text/html' }[query] ?? 'Text/HTML';
    return response.writeHead(200, { 'Content-Type': type, ...(query === 'gzip' && { 'Content-Encoding': 'gzip' }) }).end(page);
  }
  if (path === '/to') return response.writeHead(302, { Location: decodeURIComponent(query) }).end();
  if (path.startsWith('/silent')) return;
  if (path.startsWith('/closed')) return request.socket.destroy();
  if (path.startsWith('/cut')) {
    response.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': 1000 }).write('x');
    return setTimeout(() => request.socket.destroy(), 20);
  }
  if (path.startsWith('/missing')) return response.writeHead(404, { 'Content-Type': 'text/html' }).end();
  return response.writeHead(200, { 'Content-Type': 'image/jpeg' }).end(path.includes('generated') ? generated : noMarker);
};

let port: number;
let otherPort: number;
let site: string;

beforeAll(async () => {
  port = await serve(http.createServer(answer));
  otherPort = await serve(http.createServer(answer));
  site = `http://127.0.0.1:${port}`;
});

interface Report {
  files: { path: string; page: string | null }[];
  images_not_downloaded: { path: string; page: string | null; reason: string }[];
  pages: { path: string; images_found: number; more_images: boolean; embedded_images: number; unusable_addresses: number }[];
  pages_not_read: { path: string; reason: string; http_status: number | null }[];
  partial: boolean;
}

async function report(args: string[], locale?: Record<string, string>): Promise<Report & { code: number | null; stderr: string }> {
  const { code, stdout, stderr } = await imprinta(root, ['scan', '--json', ...args], locale && { locale });
  if (stdout === '') throw new Error(stderr);
  return { ...JSON.parse(stdout), code, stderr };
}

/** The images a page is found to have, without the address of the site. */
async function imagesOf(path: string, html: string | Buffer, query = ''): Promise<string[]> {
  pages[path] = html;
  const { files, images_not_downloaded: failed } = await report([site + path + query]);
  return [...files, ...failed].map(({ path }) => path.replace(site, ''));
}

test.concurrent('finds one version of each image that the HTML shows', async () => {
  const html = `<!doctype html><title><img src=/no-title.jpg></title>
    <link rel=icon href=/no-icon.jpg><meta property=og:image content=/no-social.jpg>
    <style>body { background: url(/no-css.jpg) }</style><script>'<img src="/no-script.jpg">'</script>
    <img src=no-base-yet.jpg><base href="/base/"><base href="/no-second/">
    <!-- <img src=/no-comment.jpg> --><a href=/no-link.jpg>a</a><p style="background: url(/no-style.jpg)">
    <IMG SRC=" relative.jpg#part "><img src="relative.jpg"><img src="../up.jpg?a=1&amp;b=2">
    <img src=/no-1x.jpg srcset="/no-small.jpg 300w, /wide,comma.jpg 1200w,/no-medium.jpg 600w">
    <img src=/no-1x.jpg srcset="/no-15.jpg 1.5x,/dense.jpg 3x, /no-2x.jpg 2x"><img src=/src.jpg srcset="/no-half.jpg .5x">
    <img srcset=",, /only.jpg,"><img srcset="/no-bad.jpg 5q, /no-height.jpg 5h, /no-both.jpg 9w 9x, /no-zero.jpg 0w, /no-brackets.jpg 9w (a, b), /valid.jpg 1w 1h">
    <img src=/no-stand-in.jpg data-src=/lazy.jpg><img src="data:image/gif;base64,AA" data-srcset="/no-lazy-small.jpg 1w, /lazy-set.jpg 2w" srcset="data:, 9w">
    <picture><source srcset="data:,"><source srcset="/no-alternative.jpg 1x"><img src=/in-picture.jpg></picture>
    <picture><source srcset="data:,"><source data-srcset="/no-p-small.jpg 1w, /first.jpg 2w"><source srcset=/no-next.jpg><img alt=""></picture>
    <video poster=/no-poster.jpg><source src=/no-video.jpg srcset=/no-video.jpg></video><input type=image src=/no-input.jpg>
    <noscript><img src=/noscript.jpg></noscript><template><img src=/no-template.jpg><template></template><img src=/no-template.jpg></template>
    <svg><title/><style/><image href=/no-svg.jpg /></svg><iframe srcdoc="<img src=/no-frame.jpg>"><img src=/no-frame.jpg></iframe>
    <img src="#"><img src=""><img><img src=about:blank><image src=/image.jpg><b><i></b><img src=/last.jpg`;

  expect(await imagesOf('/found', `${html}>`)).toEqual([
    '/no-base-yet.jpg', '/base/relative.jpg', '/up.jpg?a=1&b=2', '/wide,comma.jpg', '/dense.jpg', '/src.jpg', '/only.jpg', '/valid.jpg',
    '/lazy.jpg', '/lazy-set.jpg', '/in-picture.jpg', '/first.jpg', '/noscript.jpg', '/image.jpg', '/last.jpg',
  ]);
  // From where the page is after a redirect, and whatever a base that browsers ignore says.
  pages['/folder/moved'] = '<base href="data:,"><img src=moved.jpg>';
  expect((await report([`${site}/to?/folder/moved`])).files).toMatchObject([{ path: `${site}/folder/moved.jpg` }]);
});

test.concurrent('reads addresses in the encoding of the page', async () => {
  const image = '<img src="/caf\u00E9.jpg">';
  const latin = Buffer.from(image, 'latin1');
  // In ISO-8859-2 this is an ą, in the encoding of old western pages a ±.
  const latin2 = Buffer.from('<img src="/\xB1.jpg">', 'latin1');

  expect(
    await Promise.all([
      imagesOf('/utf-8', image),
      imagesOf('/declared', Buffer.concat([Buffer.from('<meta charset="ISO-8859-2">'), latin2])),
      imagesOf('/header', latin2, '?latin2'),
      imagesOf('/utf-16', Buffer.from(`\uFEFF${image}`, 'utf16le')),
      imagesOf('/unknown', Buffer.concat([Buffer.from('<meta charset="nothing">'), latin])),
    ]),
  ).toEqual([['/caf%C3%A9.jpg'], ['/%C4%85.jpg'], ['/%C4%85.jpg'], ['/caf%C3%A9.jpg'], ['/caf%C3%A9.jpg']]);
});

test.concurrent('the list has the images under their page, with files and folders, and each address once', async () => {
  pages['/article'] = '<img src=/a-generated.jpg><img src=/b.jpg><img src=/missing.jpg><img src="data:,"><img src="http://a:secret@example.com/">';
  pages['/second'] = '<img src=/a-generated.jpg><img src=/c-generated.jpg>';
  pages['/script'] = '<div id=app></div>';
  const folder = await folderWith({ 'photos/a.jpg': 'jpeg/xmp-edited.jpg' });
  const args = [`${site}/article`, 'photos', `${site}/second#top`, `${site}/b.jpg`, `${site}/script`, `${site}/missing-page`];

  const [text, italian, csv, json] = await Promise.all([
    imprinta(folder, ['scan', ...args]),
    imprinta(folder, ['scan', '--all', `${site}/second`], { locale: { LC_ALL: 'it_IT.UTF-8' } }),
    imprinta(folder, ['scan', '--csv', ...args]),
    imprinta(folder, ['scan', '--json', ...args]),
  ]);

  expect(text).toMatchObject({ code: 1, stderr: '' });
  expect(text.stdout.split('\n\n')[0]).toBe(`\
Web page              ${site}/article
                      Images found: 3
                      Images or placeholders written inside the page itself, not
                      scanned: 1
                      Images whose address this tool does not open, not scanned:
                      1
  Generated with AI     ${site}/a-generated.jpg
  Image not downloaded  ${site}/missing.jpg
                        There is nothing at this address. (Code 404)
Edited with AI        photos/a.jpg
Web page              ${site}/second
                      Images found: 2
                      Already in this Report, and not repeated: 1
  Generated with AI     ${site}/c-generated.jpg
Web page              ${site}/script
                      Images found: 0
                      No images to download were found in this page. JavaScript
                      may add them, and this tool does not run it.
Page not read         ${site}/missing-page
                      There is nothing at this address. (Code 404)`);
  expect(text.stdout).toMatch(/Total +4\n/);
  expect(text.stdout).toContain(`
Images that could not be downloaded, which are not counted: 1
Web pages that could not be read, whose images are not counted: 1
Some images of a web page may be missing: this tool reads the page as the site
sends it, without running JavaScript, and leaves out backgrounds, icons and
previews for social networks.
What was read from an address is the copy`);

  // One page alone gives the list too, never the details.
  expect(italian.stdout).toMatch(/^Pagina web {16}http.*\n {26}Immagini trovate: 2\n {2}Generata con IA /);
  expect(italian.stdout).toContain('\nAlcune immagini di una pagina web possono mancare: ');

  expect(csv.stdout.split('\r\n').slice(1).map((line) => line.split(',', 2).join())).toEqual([
    `"${site}/a-generated.jpg","Generated with AI"`,
    `"${site}/b.jpg","No marker found"`,
    '"photos/a.jpg","Edited with AI"',
    `"${site}/c-generated.jpg","Generated with AI"`,
    '',
  ]);
  expect(csv.stderr).toBe(json.stderr);
  expect(json.stderr).toBe(`\
Page not read: ${site}/missing-page
  There is nothing at this address. (Code 404)
Web page: ${site}/article
  Images or placeholders written inside the page itself, not scanned: 1
  Images whose address this tool does not open, not scanned: 1
Web page: ${site}/second
  Already in this Report, and not repeated: 1
Web page: ${site}/script
  No images to download were found in this page. JavaScript may add them, and this tool does not run it.
Image not downloaded: ${site}/missing.jpg
  There is nothing at this address. (Code 404)
Some images of a web page may be missing: this tool reads the page as the site sends it, without running JavaScript, and leaves out backgrounds, icons and previews for social networks.
`);
  expect(JSON.parse(json.stdout)).toMatchObject({
    files: [
      { path: `${site}/a-generated.jpg`, page: `${site}/article` },
      { path: `${site}/b.jpg`, page: `${site}/article` },
      { path: 'photos/a.jpg', page: null },
      { path: `${site}/c-generated.jpg`, page: `${site}/second` },
    ],
    images_not_downloaded: [{ path: `${site}/missing.jpg`, page: `${site}/article`, reason: 'not_found', http_status: 404 }],
    pages: [
      { path: `${site}/article`, images_found: 3, more_images: false, embedded_images: 1, unusable_addresses: 1 },
      { path: `${site}/second`, images_found: 2 },
      { path: `${site}/script`, images_found: 0 },
    ],
    pages_not_read: [{ path: `${site}/missing-page`, reason: 'not_found', http_status: 404 }],
    partial: false,
  });
  // One request tells a page from an image: three runs asked for this page, once each.
  expect(requests.filter((url) => url === '/article')).toHaveLength(3);
});

test.concurrent('the exit code is 0 only for a page whose images were all read', async () => {
  pages['/clean'] = '<img src=/clean.jpg>';
  pages['/empty'] = '<p>';
  pages['/not-opened'] = '<img src=/clean.jpg><img src="ftp://example.com/a.jpg">';
  pages['/page-as-image'] = '<img src=/empty>';

  const [clean, empty, notOpened, soft] = await Promise.all(['/clean', '/empty', '/not-opened', '/page-as-image'].map((path) => report([site + path])));

  expect(clean?.code).toBe(0);
  expect(empty?.code).toBe(1);
  expect(notOpened).toMatchObject({ code: 1, files: [{}], images_not_downloaded: [] });
  expect(soft).toMatchObject({ code: 1, images_not_downloaded: [{ path: `${site}/empty`, reason: 'web_page' }] });
});

test.concurrent('stops at the limits of a page, and a hostile one does not block the command', async () => {
  const numbered = (count: number) => Array.from({ length: count }, (_, index) => `<img src=http://127.0.0.2/${index}.jpg>`).join('');
  const long = 'x'.repeat(9_000);
  pages['/1000'] = numbered(1_000);
  pages['/1001'] = numbered(1_001);
  pages['/10-mb'] = Buffer.alloc(10_000_000, '<div><svg>');
  pages['/over-10-mb'] = Buffer.alloc(10_000_001, ' ');
  pages['/bomb'] = gzipSync(Buffer.alloc(10_000_001, ' '));
  pages['/hostile'] = `<base href="/${'b/'.repeat(4_000)}"><img src=/${long}><img srcset="${'a 1w,'.repeat(200_000)}"><img srcset="a ${'('.repeat(500_000)}">${'<img src=a>'.repeat(400_000)}`;

  // Private addresses from a public page: refused without a request.
  const paths = ['/1000', '/1001', '/10-mb', '/over-10-mb', '/bomb?gzip', '/hostile'];
  const { pages: read, pages_not_read: notRead } = await report(paths.map((path) => site + path));

  expect(read).toMatchObject([
    { images_found: 1_000, more_images: false },
    { images_found: 1_000, more_images: true },
    { images_found: 0 },
    { images_found: 1, more_images: true, unusable_addresses: 1 },
  ]);
  expect(notRead).toMatchObject([{ reason: 'too_large' }, { reason: 'too_large' }]);
});

test.concurrent('only a page the person named on a private host reaches it', async () => {
  const publicSite = `http://public.example.com:${port}`;
  const image = (host: string) => `<img src="http://${host}/generated.jpg?${Math.random()}">`;
  pages['/own'] = [`127.0.0.1:${port}`, `127.0.0.1:${otherPort}`, `public.example.com:${port}`].map(image).join('');
  pages['/others'] = [`127.0.0.2:${port}`, `localhost:${port}`, `private.example.com:${port}`].map(image).join('');
  pages['/public'] = `${image(`127.0.0.1:${port}`)}<img src="/to?${encodeURIComponent(`${site}/generated.jpg?private`)}"><base href="${site}/"><img src=generated.jpg?private>`;
  const toPublic = `${site}/to?${encodeURIComponent(`${publicSite}/public`)}`;

  const [own, others, fromPublic, redirected] = await Promise.all(
    [`${site}/own`, `${site}/others`, `${publicSite}/public`, toPublic].map((address) => report([address], network())),
  );

  expect(own).toMatchObject({ files: [{}, {}, {}], images_not_downloaded: [] });
  for (const refused of [others, fromPublic, redirected]) {
    expect(refused?.files).toEqual([]);
    expect(refused?.images_not_downloaded.map(({ reason }) => reason)).toEqual(Array(3).fill('private_address'));
  }
  expect(requests).not.toContain('/generated.jpg?private');

  // Refused to the page, not to the person who names it too.
  const named = `${site}/generated.jpg?private-named`;
  pages['/then-named'] = `<img src="${named}">`;
  expect(await report([`${publicSite}/then-named`, named], network())).toMatchObject({ files: [{ path: named, page: null }] });
});

test.concurrent('gives up on a site that does not answer, and on a page that takes too long', async () => {
  pages['/dead'] = `${[1, 2, 3, 4, 5].map((n) => `<img src=http://public.example.com:${port}/silent-${n}.jpg>`).join('')}<img src=/alive.jpg>`;
  // The answer after the first starts the count again.
  pages['/closed'] = ['closed-1', 'between', 'closed-2', 'closed-3', 'closed-4', 'closed-5'].map((name) => `<img src=/${name}.jpg>`).join('');
  pages['/after-closed'] = '<img src=/alive-again.jpg>';
  // It answers: with redirects to a dead site, then with downloads that break off.
  const answers = [1, 2, 3].map((n) => `/to?${encodeURIComponent(`http://127.0.0.1:1/${n}.jpg`)}`).concat('/cut-1.jpg', '/cut-2.jpg', '/cut-3.jpg');
  pages['/answers'] = [...answers, '/after-answers.jpg'].map((path) => `<img src="${path}">`).join('');
  pages['/long'] = '<img src=/long-1.jpg><img src=/long-2.jpg>';

  const [dead, closed, answering, long] = await Promise.all([
    report([`${site}/dead`], network({ shorter: { 30_000: 600 } })),
    report([`${site}/closed`, `${site}/after-closed`]),
    report([`${site}/answers`]),
    // From the first image on, the clock is an hour ahead.
    report([`${site}/long`], network({ atAnswer: "if (request.path === '/long-1.jpg') { const now = performance.now(); performance.now = () => now + 3_600_000; }" })),
  ]);

  expect(dead.images_not_downloaded.map(({ reason }) => reason)).toEqual([...Array(3).fill('no_answer'), ...Array(2).fill('site_given_up')]);
  expect(dead.files).toMatchObject([{ path: `${site}/alive.jpg` }]);
  expect(closed.images_not_downloaded.map(({ reason }) => reason)).toEqual([...Array(4).fill('connection'), 'site_given_up']);
  expect(requests.filter((url) => url.startsWith('/closed-'))).toHaveLength(4);
  // The next page starts again.
  expect(closed.files).toMatchObject([{ path: `${site}/between.jpg` }, { path: `${site}/alive-again.jpg` }]);
  expect(answering.images_not_downloaded.map(({ reason }) => reason)).toEqual(Array(6).fill('connection'));
  expect(answering.files).toMatchObject([{ path: `${site}/after-answers.jpg` }]);
  expect(long).toMatchObject({ files: [{ path: `${site}/long-1.jpg` }], images_not_downloaded: [{ reason: 'page_too_slow' }] });
});

test.concurrent('a terminal shows how far a page is, apart from the Report, and Ctrl-C leaves the partial one', async () => {
  pages['/progress'] = '<img src=/p1-generated.jpg><img src=/silent.jpg><img src=/never-asked.jpg>';
  const locale = network({ atAnswer: '', shorter: {} });
  const interrupt = `
    process.stderr.isTTY = true;
    const write = process.stderr.write;
    process.stderr.write = function (text, ...rest) {
      if (text.includes('2 of 3')) setTimeout(() => process.kill(process.pid, 'SIGINT'), 100);
      return write.call(this, text, ...rest);
    };`;
  const { code, stdout, stderr } = await imprinta(root, ['scan', `${site}/progress`], { locale, preload: onTerminal() + interrupt });

  expect(code).toBe(130);
  expect(stderr).toBe('\r\u001b[KImage 1 of 3 in the page…\r\u001b[K\r\u001b[KImage 2 of 3 in the page…\r\u001b[K');
  expect(stdout).toMatch(/^\S+Web page\S+ +http.*\n +Images found: 3\n {2}\S+Generated with AI\S+ +http.*p1-generated\.jpg\n\nPartial report: [^]*Total +1\n[^]*Some images of a web page may be missing/);
  expect(requests).not.toContain('/never-asked.jpg');
});
