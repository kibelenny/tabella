// Takes the README screenshots: the real extension (test build), sending to the demo shop's API.
// Usage: npm run screenshots
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { startDemo } from '../demo/server.mjs';

const out = resolve(import.meta.dirname, '../docs/images');
const extension = resolve(import.meta.dirname, '../dist-test');
const API = 'http://localhost:3000';

// Reuses the demo shop if `npm run demo` is already running, but never someone else's server on the port.
const server = await startDemo(3000).catch(async (error) => {
  const page = await fetch(API).then((r) => r.text(), () => '');
  if (error.code === 'EADDRINUSE' && page.includes('<title>Chai &amp; Co')) return null;
  throw error;
});

const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  deviceScaleFactor: 2,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const base = `chrome-extension://${new URL(worker.url()).host}`;
  const page = await context.newPage();
  await page.goto(API);

  const shoot = async (target, name, width, height, colorScheme = 'light') => {
    await target.setViewportSize({ width, height });
    await target.emulateMedia({ colorScheme });
    await target.mouse.move(0, 0);
    await target.waitForTimeout(200);
    await target.screenshot({ path: `${out}/${name}.png` });
  };
  const importCurl = (target, command) =>
    target.getByRole('textbox', { name: 'URL' }).evaluate((element, text) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', text);
      element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    }, command);
  const send = async (target, status) => {
    await target.getByRole('button', { name: 'Send', exact: true }).click();
    await target.locator('.status-line strong', { hasText: status }).waitFor();
  };
  const dismiss = (target) => target.getByRole('button', { name: 'Dismiss' }).click();
  const row = (target, text) => target.getByRole('treeitem').filter({ hasText: text }).first();

  // Some history first.
  await page.goto(`${base}/app.html`);
  for (const [command, status] of [
    [`curl ${API}/v1/orders/999`, '404'],
    [`curl ${API}/v1/customers/cus_7294`, '200'],
    // Sets a status the order already has, so a shop someone has open doesn't change.
    [`curl -X PATCH ${API}/v1/orders/1042 --json '{"status":"paid"}'`, '200'],
  ]) {
    await importCurl(page, command);
    await send(page, status);
  }

  // Side panel: a curl command copied from DevTools, sent.
  const search = `curl '${API}/v1/orders/search' -H 'accept: application/json' -H 'x-client: web' -H 'sec-fetch-mode: cors' -H 'content-type: application/json' --data-raw '{
  "status": "all",
  "page": 1
}'`;
  await importCurl(page, search);
  await send(page, '200');
  await row(page, /^0: /).click();
  await row(page, /^customer: /).click();
  await row(page, /^email: /).click();
  await shoot(page, 'panel-request', 400, 800);

  await dismiss(page);
  await page.getByRole('tab', { name: 'Cookies' }).click();
  await page.locator('.cookies li').first().waitFor();
  await page.getByRole('searchbox').fill('nairobi');
  await page.locator('.matches').waitFor();
  await shoot(page, 'panel-cookies', 400, 800);

  await page.getByRole('tab', { name: 'Headers' }).first().click();
  await page.getByRole('button', { name: 'History', exact: true }).click();
  await page.locator('.list li').first().waitFor();
  await shoot(page, 'panel-history', 400, 800);

  // Full tab, in both themes.
  const tab = await context.newPage();
  await tab.setViewportSize({ width: 1280, height: 720 });
  await tab.goto(`${base}/app.html?tab`);
  await importCurl(tab, search);
  await dismiss(tab);
  await send(tab, '200');
  await row(tab, /^0: /).click();
  await row(tab, /^customer: /).click();
  await row(tab, /^email: /).click();
  await shoot(tab, 'tab-light', 1280, 720);
  await shoot(tab, 'tab-dark', 1280, 720, 'dark');
} finally {
  await context.close();
  server?.close();
}
