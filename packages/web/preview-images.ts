import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { TEXTS, TOOL_NAME, type Language } from '@imprinta/report';

/*
 * Makes the image that is shown with a shared link, one for each language:
 * public/preview-en.png and public/preview-it.png. They are in the repo, and not
 * made by the build, which would need a browser. Make them again when the name
 * or the sentence changes, on a Mac, whose fonts they have:
 *
 *   node packages/web/preview-images.ts
 */

const [name = '', rest = ''] = TOOL_NAME.split(' – ');

function pageOf(language: Language): string {
  return `<!doctype html>
    <html lang="${language}">
      <meta charset="utf-8">
      <style>
        body { box-sizing: border-box; width: 1200px; height: 630px; margin: 0; padding: 0 100px; display: flex; flex-direction: column; justify-content: center; background: #fff; color: #0a0a0a; font-family: 'Helvetica Neue', Arial, sans-serif; }
        b { font-size: 136px; line-height: 1; letter-spacing: -0.035em; margin-left: -8px; }
        span { margin-top: 20px; font-size: 54px; font-weight: 500; letter-spacing: -0.015em; }
        p { margin: 56px 0 0; padding-top: 44px; border-top: 2px solid #d4d4d4; font-size: 38px; line-height: 1.35; color: #525252; text-wrap: balance; }
      </style>
      <b>${name}</b><span>${rest}</span><p>${TEXTS[language].page.opening.lead}</p>
    </html>`;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const language of ['en', 'it'] as const) {
    await page.setContent(pageOf(language));
    await page.screenshot({ path: fileURLToPath(new URL(`public/preview-${language}.png`, import.meta.url)) });
  }
} finally {
  await browser.close();
}
