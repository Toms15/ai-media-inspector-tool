import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { preview } from 'vite';

const corpus = new URL('../../../vendor/ai-media-inspector/tests/corpus/', import.meta.url);
const cli = fileURLToPath(new URL('../../cli/src/cli.ts', import.meta.url));

test('scans a chosen folder without any network request', async ({ page }, testInfo) => {
  const folder = testInfo.outputPath('photos');
  const files = {
    'generated.jpg': 'jpeg/xmp-generated.jpg',
    // A character that reorders text in the name, and compressed metadata, inflated in the browser.
    'deep/<i>edited\u202E<i>.png': 'png/itxt-xmp-compressed-edited.png',
    'plain.jpg': 'jpeg/no-metadata.jpg',
    'animation.gif': 'other/gif.gif',
    '.hidden/generated.jpg': 'jpeg/xmp-generated.jpg',
  };
  for (const [name, image] of Object.entries(files)) {
    await mkdir(dirname(join(folder, name)), { recursive: true });
    await copyFile(new URL(image, corpus), join(folder, name));
  }
  await writeFile(join(folder, 'notes.txt'), 'Not an image');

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

    await expect(page.getByRole('status').first()).toHaveText('Scan complete. Images: 4.');
    await expect(page.getByRole('radiogroup', { name: 'Images by status' }).locator('label')).toHaveText([
      'All images4',
      'Generated with AI1',
      'Edited with AI1',
      'Needs review0',
      'No marker found1',
      'Unsupported format1',
      'Analysis error0',
    ]);

    await page.getByRole('radio', { name: 'Edited with AI' }).check();
    await expect(page.locator('tbody tr')).toHaveText(['photos/deep/<i>edited\uFFFD<i>.pngEdited with AI']);

    await page.getByLabel('Language').selectOption('it');
    await expect(page.locator('html')).toHaveAttribute('lang', 'it');
    await expect(page.locator('tbody tr')).toContainText('Modificata con IA');

    // Both filters hold at once.
    await page.getByRole('radio', { name: 'Né IPTC né C2PA' }).check();
    await expect(page.locator('tbody tr')).toHaveCount(0);
    await page.getByRole('radio', { name: 'Solo IPTC' }).check();

    const opener = page.getByRole('button', { name: 'photos/deep/<i>edited\uFFFD<i>.png' });
    await opener.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Dettagli dell’immagine' })).toContainText(/<i>edited\uFFFD<i>\.png.*Segnale decisivo/s);
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();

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
    await expect(page.locator('tbody tr')).toHaveCount(0);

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
