// Takes screenshots of the test build for a visual check. Needs: npm run build:test, npm run test:server
// Usage: node scripts/screenshots.mjs <output folder>
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const out = resolve(process.argv[2] ?? 'test-results/screenshots');
const extension = resolve(import.meta.dirname, '../dist-test');
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
const site = await context.newPage();
await site.goto('http://localhost:4787/set-cookie');
const page = await context.newPage();
await page.goto(`chrome-extension://${new URL(worker.url()).host}/app.html`);

const shoot = async (name, width, height, colorScheme = 'light') => {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ colorScheme });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/${name}.png` });
};

await shoot('1-empty', 380, 760);
await page.getByRole('textbox', { name: 'URL' }).evaluate((element) => {
  const clipboardData = new DataTransfer();
  clipboardData.setData(
    'text/plain',
    `curl 'http://localhost:4787/big' -H 'accept: application/json' -H 'authorization: Bearer abc.def' -H 'sec-fetch-mode: cors' -H 'content-type: application/json' --data-raw '{"status":"active","page":2}' --proxy x`,
  );
  element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
});
await page.getByRole('button', { name: 'Send', exact: true }).click();
await page.getByRole('treeitem').first().waitFor();
await page.getByRole('treeitem').nth(3).click();
await page.getByRole('treeitem').nth(5).click();
await shoot('2-panel', 380, 760);
await page.getByRole('tab', { name: 'Headers' }).first().click();
await shoot('3-tab', 1280, 720);
await shoot('4-tab-dark', 1280, 720, 'dark');
await page.getByRole('tab', { name: 'Cookies' }).click();
await page.getByRole('searchbox').fill('user7@');
await page.waitForTimeout(400);
await shoot('5-panel-dark', 380, 760, 'dark');
await page.getByRole('tab', { name: 'Body' }).click();
await page.getByRole('radio', { name: 'form-data' }).check();
await page.getByLabel('Field 1 name').fill('document');
await page.getByLabel('Field 1 type').selectOption('file');
await page.getByRole('textbox', { name: 'URL' }).fill('https://localhost:9/');
await page.getByRole('button', { name: 'Dismiss' }).click();
await shoot('6-form-narrow', 320, 640);
await page.getByRole('button', { name: 'History', exact: true }).click();
await shoot('7-history', 380, 640);
await context.close();
