import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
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

test('scans a chosen folder without any network request', async ({ page }, testInfo) => {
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

  // The built page, on any free port.
  const server = await preview({
    root: fileURLToPath(new URL('..', import.meta.url)),
    preview: { port: 0 },
    logLevel: 'error',
  });
  try {
    await page.goto(server.resolvedUrls?.local[0] ?? '');
    const requests: string[] = [];
    page.on('request', (request) => requests.push(request.url()));

    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Choose a folder' }).click();
    await (await chooser).setFiles(folder);

    await expect(page.getByRole('status').first()).toHaveText('Scan complete. Images: 5.');
    const sections = page.getByRole('navigation', { name: 'Go to' }).getByRole('button');
    await expect(sections).toHaveText(['1 To look at', '2 Declare AI', '2 The rest']);
    // The image that is only online has this status too, and the page says where it is.
    const panel = page.getByRole('button', { name: 'Figures for all the images (5)' });
    await expect(panel).toHaveAccessibleDescription(/No marker found: 2/);
    await expect(page.getByRole('button', { name: 'No marker found (1)' })).toHaveAccessibleDescription(/under “To look at”.*: 1\.$/);

    // With few images every group is open. A number leads to its section.
    const rows = page.locator('[aria-haspopup=dialog][id^=image-]');
    await expect(rows).toHaveCount(5);
    await sections.nth(1).press('Enter');
    await expect(page.getByRole('heading', { name: 'Declare AI (2)' })).toBeFocused();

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
    await expect(sections).toHaveText(['0 of 1 To look at', '1 of 2 Declare AI', '0 of 2 The rest']);
    await expect(panel).toBeVisible();

    await page.getByLabel('Language').selectOption('it');
    await expect(page.locator('html')).toHaveAttribute('lang', 'it');
    await expect(rows).toContainText('Modificata con IA');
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
    await page.keyboard.press('Escape');
    await expect(rows.nth(1)).toBeFocused();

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
