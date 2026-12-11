import { expect, test } from '@playwright/test';
// @ts-expect-error The demo is plain JavaScript.
import { startDemo } from '../../demo/server.mjs';

const PORT = 4790;
const SHOP = `http://localhost:${PORT}`;

test('the demo shop makes API calls with its session cookie, and refuses calls without it', async ({ page }) => {
  const server = await startDemo(PORT);
  try {
    const calls: string[] = [];
    page.on('response', (r) => r.url().includes('/v1/') && calls.push(`${r.request().method()} ${new URL(r.url()).pathname} ${r.status()}`));
    await page.goto(SHOP);
    await expect(page.getByText('Demo admin, manager')).toBeVisible();
    await page.getByRole('row', { name: /ORD-2026-1041/ }).click();
    await page.getByRole('button', { name: 'Mark as shipped' }).click();
    await expect(page.getByText('KES 1,200.00, shipped')).toBeVisible();
    await page.getByRole('button', { name: 'All' }).click();
    await expect(page.getByRole('row')).toHaveCount(5);
    await page.screenshot({ path: test.info().outputPath('shop.png') });

    expect(calls.sort()).toEqual(
      [
        'GET /v1/session 200',
        'POST /v1/orders/search 200',
        'GET /v1/orders/1041 200',
        'GET /v1/customers/cus_7287 200',
        'PATCH /v1/orders/1041 200',
        'POST /v1/orders/search 200',
        'GET /v1/orders/1041 200',
        'GET /v1/customers/cus_7287 200',
        'POST /v1/orders/search 200',
      ].sort(),
    );
    expect((await fetch(`${SHOP}/v1/orders/1042`)).status).toBe(401);
  } finally {
    server.close();
  }
});
