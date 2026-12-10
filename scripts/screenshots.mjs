// Takes the README screenshots: the real extension (test build), sending to the small demo API below.
// Usage: npm run screenshots
import { once } from 'node:events';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const out = resolve(import.meta.dirname, '../docs/images');
const extension = resolve(import.meta.dirname, '../dist-test');
const API = 'http://localhost:3000';

const order = (id, name, city, total, items) => ({
  id,
  reference: `ORD-2026-${id}`,
  status: 'paid',
  total,
  currency: 'KES',
  customer: { id: `cus_${id * 7}`, name, email: `${name.split(' ')[0].toLowerCase()}@example.com`, verified: id % 2 === 0 },
  delivery: { city, method: 'courier', notes: null },
  items: items.map(([sku, quantity]) => ({ sku, quantity })),
});
const orders = {
  data: [
    order(1042, 'Amina Otieno', 'Nairobi', 4850.5, [['TEA-500', 2], ['MUG-BLUE', 1]]),
    order(1041, 'Brian Mwangi', 'Kisumu', 1200, [['TEA-250', 4]]),
    order(1038, 'Chloe Njeri', 'Mombasa', 9900, [['KETTLE-1L', 1], ['TEA-500', 1], ['MUG-RED', 2]]),
    order(1035, 'David Kimani', 'Nakuru', 640, [['MUG-BLUE', 1]]),
  ],
  page: { number: 1, size: 20, total: 4 },
};

const server = createServer((req, res) => {
  const reply = (status, data, headers = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', ...headers });
    res.end(JSON.stringify(data));
  };
  const path = req.url.split('?')[0];
  if (path === '/login') {
    const cookies = ['session=x; HttpOnly; SameSite=Strict', 'csrf_token=x; SameSite=Lax', 'locale=en'];
    return reply(200, {}, { 'set-cookie': cookies.map((cookie) => `${cookie}; Path=/`) });
  }
  if (path === '/v1/orders/search') return reply(200, orders);
  if (path === '/v1/orders' && req.method === 'POST') return reply(201, orders.data[0]);
  if (path === '/v1/customers/cus_7294') return reply(200, orders.data[0].customer);
  return reply(404, { error: { code: 'not_found', message: 'No such resource' } });
}).listen(3000);
// Rejects if the port is taken, so we never screenshot someone else's server.
await once(server, 'listening');

const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  deviceScaleFactor: 2,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const base = `chrome-extension://${new URL(worker.url()).host}`;
  const page = await context.newPage();
  await page.goto(`${API}/login`);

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
    [`curl ${API}/v1/orders --json '{"sku":"TEA-500","quantity":2}'`, '201'],
  ]) {
    await importCurl(page, command);
    await send(page, status);
  }

  // Side panel: a curl command copied from DevTools, sent.
  const search = `curl '${API}/v1/orders/search' -H 'accept: application/json' -H 'x-client: web' -H 'sec-fetch-mode: cors' -H 'content-type: application/json' --data-raw '{
  "status": "paid",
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
  server.close();
}
