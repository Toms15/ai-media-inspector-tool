import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { preview } from 'vite';

const corpus = new URL('../../../vendor/ai-media-inspector/tests/corpus/', import.meta.url);
const cli = fileURLToPath(new URL('../../cli/src/cli.ts', import.meta.url));

/** An image that a browser can decode: those of the corpus have no pixels. */
function onePixelPng(): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [length, crc] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(data.length);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  // 1 by 1, 8 bits of grey.
  const header = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0]);
  const signature = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1');
  return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.from([0, 128]))), chunk('IEND', Buffer.alloc(0))]);
}

/** The built page, on any free port. */
function servePage() {
  return preview({ root: fileURLToPath(new URL('..', import.meta.url)), preview: { port: 0 }, logLevel: 'error' });
}

/** In the details, in the Report and in "How it works": the page cannot check signatures, and names no option of the command. */
const NOT_VERIFIED = 'This tool does not check the signature: what the Content Credentials say could have been altered.';

test('scans a chosen folder without any network request', async ({ page, context }, testInfo) => {
  const folder = testInfo.outputPath('photos');
  const files = {
    'generated.jpg': 'jpeg/xmp-generated.jpg',
    // A character that reorders text in the name, and compressed metadata, inflated in the browser.
    'deep/<i>edited\u202E<i>.png': 'png/itxt-xmp-compressed-edited.png',
    'online.jpg': 'jpeg/remote-reference.jpg',
    'animation.gif': 'other/gif.gif',
    '.hidden/generated.jpg': 'jpeg/xmp-generated.jpg',
  };
  for (const [name, image] of Object.entries(files)) {
    await mkdir(dirname(join(folder, name)), { recursive: true });
    await copyFile(new URL(image, corpus), join(folder, name));
  }
  await writeFile(join(folder, 'notes.txt'), 'Not an image');
  await writeFile(join(folder, 'plain.png'), onePixelPng());

  const server = await servePage();
  try {
    await page.goto(server.resolvedUrls?.local[0] ?? '');
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    // The opening: one title, a command to copy, and links that say nothing to the other sites.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText([
      'Imprinta – AI Image Provenance Find which images declare the use of AI, or declare it yourself.',
    ]);
    // Before anything takes the focus, which would scroll the page.
    const chooseFolder = page.getByRole('button', { name: 'Choose a folder' });
    await expect(chooseFolder).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Choose files' })).toBeInViewport({ ratio: 1 });
    const toCopy = 'npx imprinta@latest scan https://example.com/article';
    const copy = page.getByRole('button', { name: `Copy ${toCopy}` });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await copy.press('Enter');
    await expect(page.getByText('Command copied.')).toBeAttached();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(toCopy);
    await page.evaluate(() => (navigator.clipboard.writeText = () => Promise.reject(new Error('Refused'))));
    await copy.press('Enter');
    await expect(page.getByText(/^The browser did not let this page copy/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'npm (opens in a new tab)' })).toHaveAttribute('rel', 'noopener noreferrer');

    const chooser = page.waitForEvent('filechooser');
    await chooseFolder.press('Enter');
    await (await chooser).setFiles(folder);

    await expect(page.getByRole('status').first()).toHaveText('Scan complete. Images: 5.');
    // The opening has gone with the button that had the focus.
    await expect(page.getByRole('heading', { name: 'Report', exact: true })).toBeFocused();
    await expect(copy).toHaveCount(0);
    const sections = page.getByRole('navigation', { name: 'Go to' }).getByRole('button');
    await expect(sections).toHaveText(['1 To look at', '2 AI already declared', '2 The rest']);
    // The image that is only online has this status too, and the page says where it is.
    const panel = page.getByRole('button', { name: 'Figures for all the images (5)' });
    await expect(panel).toHaveAccessibleDescription(/No marker found: 2/);
    await expect(page.getByRole('button', { name: 'No marker found (1)' })).toHaveAccessibleDescription(/under “To look at”.*: 1\.$/);

    // With few images every group is open. A number leads to its section.
    const rows = page.locator('[aria-haspopup=dialog][id^=image-]');
    await expect(rows).toHaveCount(5);
    await sections.nth(1).press('Enter');
    await expect(page.getByRole('heading', { name: 'AI already declared (2)' })).toBeFocused();

    // Where the others are is said only of those that the filters let through.
    await page.getByRole('searchbox').fill('plain');
    await expect(page.getByRole('button', { name: 'No marker found (1 of 1)' })).toHaveAccessibleDescription(/ask where they come from\.$/);
    // Decoded by the browser and drawn, all within the page's policy.
    await expect(rows.locator('canvas')).toHaveAttribute('width', '128');

    // A figure and a search hold at once: the numbers follow them, the panel does not.
    await panel.click();
    await page.getByRole('button', { name: 'IPTC only' }).click();
    await page.getByRole('searchbox').fill('DEEP photos');
    await expect(rows).toHaveText(['<i>edited\uFFFD<i>.pngphotos/deepEdited with AIThe IPTC field says so']);
    await expect(sections).toHaveText(['0 of 1 To look at', '1 of 2 AI already declared', '0 of 2 The rest']);
    await expect(panel).toBeVisible();

    // Another section and back, by the menu and by the browser: nothing is lost, and the title takes the focus.
    const menu = page.getByRole('navigation', { name: 'Sections' });
    await menu.getByRole('link', { name: 'How it works' }).press('Enter');
    await expect(page).toHaveURL(/#how$/);
    await expect(page.getByRole('heading', { name: 'How it works' })).toBeFocused();
    await expect(menu.getByRole('link', { name: 'How it works' })).toHaveAttribute('aria-current', 'page');
    await expect(panel).toBeHidden();
    await expect(page.getByText(NOT_VERIFIED).filter({ visible: true })).toHaveCount(1);
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Scan', exact: true })).toBeFocused();
    await expect(sections).toHaveText(['0 of 1 To look at', '1 of 2 AI already declared', '0 of 2 The rest']);
    await page.goForward();
    await menu.getByRole('link', { name: 'Scan' }).click();

    // The other language has its own address. The Report stays, and so does the step before, which takes that language too.
    await page.getByRole('link', { name: 'Italiano' }).click();
    await expect(page).toHaveURL(/\/it\/#scan$/);
    await expect(page).toHaveTitle('Controlla se un’immagine dichiara l’IA · Imprinta – AI Image Provenance');
    await expect(page.locator('html')).toHaveAttribute('lang', 'it');
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /^Leggi i metadati/);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/it\/$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/it\/#how$/);
    await page.goForward();
    // The version is read out in words, and is not part of the heading.
    await expect(page.getByRole('banner')).toMatchAriaSnapshot(`
      - heading "Imprinta – AI Image Provenance" [level=1]
      - paragraph: /^Versione \\d+\\.\\d+\\.\\d+$/
      - 'button "Tema: Sistema"'
      - link "English"
      - navigation "Sezioni"
    `);
    await expect(rows).toContainText('Modificata con IA');

    // The theme, by keyboard. It is remembered, another tab opens with it, and System leaves nothing stored.
    const colours = (tab: Page) => tab.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.body).colorScheme]);
    const light = await colours(page);
    await page.getByRole('button', { name: 'Tema: Sistema' }).press('Enter');
    await expect(page.getByRole('menuitemradio', { name: 'Sistema', checked: true })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('menuitemradio', { name: 'Scuro' })).toBeFocused();
    // Held down: the menu closes and does not open again.
    await page.keyboard.down('Enter');
    await expect(page.getByRole('button', { name: 'Tema: Scuro' })).toBeFocused();
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Tema: Scuro' })).toBeFocused();
    const dark = await colours(page);
    const otherTab = await page.context().newPage();
    await otherTab.goto(page.url());
    expect(await colours(otherTab)).toEqual(dark);
    await otherTab.getByRole('button', { name: 'Tema: Scuro' }).click();
    await otherTab.getByRole('menuitemradio', { name: 'Sistema' }).click();
    await expect(page.getByRole('button', { name: 'Tema: Sistema' })).toBeVisible();
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(['imprinta-language']);
    expect(await colours(page)).toEqual(light);
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await colours(page)).toEqual(dark);
    await page.getByRole('searchbox').fill('altrove');
    await expect(page.getByText('Nessuna immagine corrisponde a questi filtri.')).toBeVisible();
    await page.getByRole('searchbox').fill('');

    // The details go through the group, and leave the focus on the image seen last.
    await rows.first().press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Dettagli dell’immagine' });
    await expect(dialog).toContainText(/<i>edited\uFFFD<i>\.png.*1 su 2.*Segnale decisivo/s);
    await expect(dialog.getByRole('heading', { name: 'Dettagli dell’immagine' })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(dialog).toContainText(/generated\.jpg.*2 su 2/s);
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(rows.nth(1)).toBeFocused();
    // Closed by the page, they leave no step behind: the one before is the other section.
    await rows.first().press('Enter');
    await page.keyboard.press('Escape');
    await expect(rows.first()).toBeFocused();
    await page.goBack();
    await expect(page).toHaveURL(/#how$/);
    await page.goForward();

    // On a narrow phone too the header stays, and nothing scrolls sideways.
    await page.setViewportSize({ width: 320, height: 600 });
    await page.getByRole('link', { name: 'Licenze di terze parti' }).focus();
    await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

    // The CSV the browser saves is the command's, with every image whatever the filters.
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Scarica il CSV' }).click();
    const csv = await readFile(await (await download).path());
    const env = { ...process.env, LC_ALL: 'it_IT.UTF-8' };
    const command = spawnSync(process.execPath, [cli, 'scan', '--csv', 'photos'], { cwd: dirname(folder), env });
    expect(csv.equals(command.stdout)).toBe(true);

    // An empty folder replaces the Report.
    const empty = testInfo.outputPath('empty');
    await mkdir(empty);
    const secondChooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Scegli una cartella' }).click();
    await (await secondChooser).setFiles(empty);
    await expect(page.getByText('Nessuna immagine trovata in ciò che è stato letto.')).toBeVisible();
    await expect(rows).toHaveCount(0);

    // Files dropped on another section open the Scan. It goes on in the background, and its end is told there.
    const how = page.getByRole('link', { name: 'Come funziona' });
    await how.click();
    await page.evaluate(() => {
      // Holds the Scan until it is told to go on.
      const { arrayBuffer } = Blob.prototype;
      const goOn = new Promise((resolve) => document.addEventListener('go-on', resolve));
      Blob.prototype.arrayBuffer = async function () {
        await goOn;
        return arrayBuffer.call(this);
      };
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(['Not a PNG'], 'dropped.png'));
      document.body.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
    });
    await expect(page).toHaveURL(/#scan$/);
    await expect(page.getByRole('button', { name: 'Annulla scansione' })).toBeVisible();
    await how.click();
    await expect(page.getByRole('link', { name: 'Analizza (scansione in corso)' })).toBeVisible();
    await page.evaluate(() => document.dispatchEvent(new Event('go-on')));
    // Only the notice: the status of the Scan is hidden with it.
    await expect(page.getByRole('status')).toContainText('Scansione completata. Immagini: 1.');
    await page.getByRole('button', { name: 'Vedi il Report' }).press('Enter');
    await expect(page.getByRole('heading', { name: 'Report', exact: true })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Vedi il Report' })).toHaveCount(0);

    expect(requests).toEqual([]);
    // And the page's policy is in force: it refuses a fetch.
    const refused = page.evaluate(
      () =>
        new Promise((resolve) => {
          document.addEventListener('securitypolicyviolation', (event) => resolve(event.effectiveDirective));
          fetch('/').catch(() => {});
        }),
    );
    expect(await refused).toBe('connect-src');
  } finally {
    await server.close();
  }
});

test('declares the origin of an image in a copy, which is then read as declared', async ({ page }, testInfo) => {
  const source = testInfo.outputPath('<i>photo.png');
  await writeFile(source, onePixelPng());
  const other = testInfo.outputPath('zebra.jpg');
  await copyFile(new URL('jpeg/c2pa-camera-capture.jpg', corpus), other);

  const server = await servePage();
  try {
    await page.goto(server.resolvedUrls?.local[0] ?? '');
    const requests: string[] = [];
    // The address of the copy is that of bytes the page holds.
    page.on('request', (request) => request.url().startsWith('blob:') || requests.push(request.url()));
    await choose(page, [source, other]);
    await page.getByRole('button', { name: '<i>photo.png' }).press('Enter');

    // By keyboard. Nothing is chosen for the person, and each mistake is told at its field.
    const dialog = page.getByRole('dialog', { name: 'Image details' });
    const name = dialog.getByRole('textbox', { name: 'AI system used (optional)' });
    const submit = dialog.getByRole('button', { name: 'Download the marked copy' });
    await expect(dialog.getByRole('radio', { checked: true })).toHaveCount(0);
    await name.fill('x'.repeat(201));
    await submit.press('Enter');
    const generated = dialog.getByRole('radio', { name: 'Generated with AI' });
    await expect(generated).toBeFocused();
    await expect(generated).toHaveAccessibleDescription('Choose what you declare.');
    await expect(name).toHaveAccessibleDescription(/at most 200 bytes/);
    // The arrows choose, and do not go to the other image.
    await generated.press('ArrowRight');
    await expect(dialog.getByRole('radio', { name: 'Edited with AI' })).toBeChecked();
    await submit.press('ArrowRight');
    await expect(dialog).toContainText('1 of 2');

    await name.fill('DALL-E');
    const downloading = page.waitForEvent('download');
    await name.press('Enter');
    const download = await downloading;
    await expect(dialog.getByRole('status')).toContainText('_i_photo-ai.png');
    expect(download.suggestedFilename()).toBe('_i_photo-ai.png');
    const copy = testInfo.outputPath('copy.png');
    await download.saveAs(copy);
    expect((await readFile(source)).equals(onePixelPng())).toBe(true);

    // One that cannot be marked says so at once, and has no form.
    await dialog.getByRole('button', { name: 'Next image' }).press('Enter');
    await expect(dialog.getByRole('region', { name: 'Declare the use of AI' })).toContainText(/^Declare the use of AIThis image cannot be marked.*C2PA/);
    await expect(submit).toHaveCount(0);
    await expect(dialog).toContainText(NOT_VERIFIED);
    await page.keyboard.press('Escape');
    await expect(page.getByText(NOT_VERIFIED).filter({ visible: true })).toHaveCount(1);

    await choose(page, [copy]);
    await page.getByRole('button', { name: 'copy.png' }).press('Enter');
    await expect(dialog).toContainText(/Edited with AI.*DALL-E/s);
    await expect(submit).toHaveCount(0);
    expect(requests).toEqual([]);
  } finally {
    await server.close();
  }
});

test('declares one image in the section of its own, step by step', async ({ page }, testInfo) => {
  const source = testInfo.outputPath('photo.png');
  await writeFile(source, onePixelPng());

  const server = await servePage();
  try {
    await page.goto(`${server.resolvedUrls?.local[0] ?? ''}#declare`);
    const section = page.getByRole('region', { name: 'Declare AI' });
    const openStep = section.locator('[aria-current=step]');
    const name = section.getByRole('textbox', { name: 'AI system used (optional)' });
    const chooseImage = async (file: string) => {
      const chooser = page.waitForEvent('filechooser');
      await section.getByRole('button', { name: 'Choose an image' }).press('Enter');
      await (await chooser).setFiles(file);
    };

    // One that cannot be marked says why in place of the form, and there is a way to another.
    await chooseImage(fileURLToPath(new URL('jpeg/c2pa-camera-capture.jpg', corpus)));
    await expect(openStep).toContainText(/The declaration.*This image cannot be marked.*C2PA/);
    await expect(name).toHaveCount(0);
    await section.getByRole('button', { name: 'Another image' }).press('Enter');
    await expect(section.getByRole('button', { name: 'Choose an image' })).toBeFocused();

    await chooseImage(source);
    await expect(section.getByRole('heading', { name: 'The declaration' })).toBeFocused();
    await section.getByRole('radio', { name: 'Edited with AI' }).press('Space');
    await name.fill('DALL-E');

    // Neither another section nor a wrong drop takes away what was entered. One image dropped does, and is not scanned.
    await page.getByRole('link', { name: 'How it works' }).click();
    await expect(name).toBeHidden();
    await page.goBack();
    await dropOn(page, ['a.png', 'b.png']);
    await expect(section.getByText(/^One image at a time/)).toBeVisible();
    await expect(name).toHaveValue('DALL-E');
    await expect(section.getByRole('radio', { name: 'Edited with AI' })).toBeChecked();
    await dropOn(page, ['dropped.png']);
    await expect(openStep).toContainText('This image cannot be marked');
    await expect(page).toHaveURL(/#declare$/);
    await section.getByRole('button', { name: 'Another image' }).click();

    await chooseImage(source);
    await expect(section.getByRole('radio', { checked: true })).toHaveCount(0);
    await expect(name).toHaveValue('');
    await section.getByRole('radio', { name: 'Generated with AI' }).press('Space');
    await name.press('Enter');
    await expect(section.getByRole('heading', { name: 'The copy' })).toBeFocused();
    await expect(openStep).toContainText('this tool does not check it');
    const download = page.waitForEvent('download');
    await section.getByRole('button', { name: 'Download the marked copy' }).press('Enter');
    expect((await download).suggestedFilename()).toBe('photo-ai.png');
    await expect(openStep).toContainText(/Marked copy.*photo-ai\.png.*The original stays as it is/);
    await expect(section.getByRole('button')).toHaveText(['Another image']);
  } finally {
    await server.close();
  }
});

test('a browser in Italian opens the page in Italian, until English is chosen', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'it-IT' });
  const page = await context.newPage();
  // Of React, when the HTML is not what it expects, and of the page's policy.
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  const server = await servePage();
  try {
    const address = server.resolvedUrls?.local[0] ?? '';
    await page.goto('about:blank');
    await page.goto(`${address}#how`);
    await expect(page).toHaveURL(`${address}it/#how`);
    await expect(page.getByRole('heading', { name: 'Quali metadati vengono letti' })).toBeVisible();
    // The main address is no step of the history: Back does not meet it.
    await page.goBack();
    await expect(page).toHaveURL('about:blank');

    // Chosen before the page's code runs, as if it never came: remembered too.
    const code = '**/assets/*.js';
    await page.route(code, (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.goto(address);
    await expect(page).toHaveURL(`${address}it/`);
    await page.getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(address);
    await page.unroute(code);
    await page.goto('about:blank');
    await page.goto(address);
    await expect(page).toHaveURL(address);

    await page.getByRole('link', { name: 'Italiano' }).click();
    await expect(page).toHaveURL(`${address}it/`);
    await page.getByRole('link', { name: 'English' }).click();
    await expect(page).toHaveURL(address);
    await page.goto('about:blank');
    await page.goto(address);
    await expect(page).toHaveURL(address);

    // A middle click opens a new tab without telling the page: still a newer choice than the Italian stored.
    await page.getByRole('link', { name: 'Italiano' }).click();
    const newTab = context.waitForEvent('page');
    await page.getByRole('link', { name: 'English' }).click({ button: 'middle' });
    await expect((await newTab).getByRole('link', { name: 'Italiano' })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await server.close();
    await context.close();
  }
});

/** Drops files that are not images, whatever their names say. */
async function dropOn(page: Page, names: string[]): Promise<void> {
  await page.evaluate((names) => {
    const dataTransfer = new DataTransfer();
    for (const name of names) dataTransfer.items.add(new File(['Not a PNG'], name));
    document.body.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
  }, names);
}

async function choose(page: Page, files: string[]): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose files' }).click();
  await (await chooser).setFiles(files);
  await expect(page.getByRole('status').first()).toHaveText(`Scan complete. Images: ${files.length}.`);
}
