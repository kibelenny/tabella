import type { Page } from '@playwright/test';
import { expect, SERVER, test, type Echo } from './fixtures';

const url = (page: Page) => page.getByRole('textbox', { name: 'URL' });

async function paste(page: Page, text: string) {
  await url(page).evaluate((element, value) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', value);
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, text);
}

const send = (page: Page) => page.getByRole('button', { name: 'Send', exact: true }).click();

async function rawResponse(page: Page): Promise<Echo> {
  await page.getByRole('tab', { name: 'Raw' }).click();
  return JSON.parse((await page.locator('.response pre').textContent())!);
}

test('pastes a curl command, sends it, and the server gets the same request', async ({ app }) => {
  await paste(
    app,
    `curl '${SERVER}/echo?a=1' -X PUT -H 'X-Test: yes' -H 'content-type: application/json' -b 'mine=1' --data-raw '{"n":1}' --proxy x`,
  );
  await expect(url(app)).toHaveValue(`${SERVER}/echo?a=1`);
  await expect(app.getByText('--proxy is not supported')).toBeVisible();
  await send(app);
  await expect(app.getByText('200 OK')).toBeVisible();
  const echo = await rawResponse(app);
  expect(echo).toMatchObject({ method: 'PUT', path: '/echo?a=1', cookies: ['mine=1'], body: '{"n":1}' });
  expect(echo.headers).toMatchObject({ 'x-test': 'yes', 'content-type': 'application/json' });
});

test('undoes an import', async ({ app }) => {
  await url(app).fill('https://first.example/');
  await paste(app, 'curl https://second.example/');
  await expect(url(app)).toHaveValue('https://second.example/');
  await app.getByRole('button', { name: 'Undo' }).click();
  await expect(url(app)).toHaveValue('https://first.example/');
});

test('clears the whole request, and can undo that', async ({ app, context, extensionId }) => {
  const clear = app.getByRole('button', { name: 'Clear request' });
  await expect(clear).toBeDisabled();
  await paste(app, `curl ${SERVER}/echo -X PUT -H 'Authorization: Bearer secret' -b a=1 --json '{"n":1}'`);
  await send(app);
  await expect(app.getByText('200 OK')).toBeVisible();

  await clear.click();
  await expect(url(app)).toHaveValue('');
  await expect(url(app)).toBeFocused();
  await expect(app.getByLabel('Method')).toHaveValue('GET');
  await expect(app.getByLabel('Header 1 name')).toHaveValue('');
  await expect(app.getByRole('tab', { name: 'Cookies', exact: true })).toBeVisible();
  await expect(app.getByText('The response will appear here.')).toBeVisible();
  await app.getByRole('tab', { name: 'Body' }).click();
  await expect(app.getByRole('radio', { name: 'None' })).toBeChecked();
  await app.getByRole('radio', { name: 'JSON' }).check();
  await expect(app.getByRole('textbox', { name: 'Body' })).toHaveValue('');
  await app.getByRole('radio', { name: 'None' }).check();

  // The saved copy is cleared too.
  await app.waitForTimeout(400);
  const again = await context.newPage();
  await again.goto(`chrome-extension://${extensionId}/app.html`);
  await expect(url(again)).toHaveValue('');
  await expect(again.getByLabel('Header 1 name')).toHaveValue('');
  await again.close();

  await app.getByRole('button', { name: 'Undo' }).click();
  await expect(url(app)).toHaveValue(`${SERVER}/echo`);
  await app.getByRole('tab', { name: 'Headers' }).click();
  await expect(app.getByLabel('Header 1 value')).toHaveValue('Bearer secret');
});

test('can undo clearing a request that only has headers', async ({ app }) => {
  await app.getByLabel('Header 1 name').fill('X-Only');
  await app.getByRole('button', { name: 'Clear request' }).click();
  await app.getByRole('button', { name: 'Undo' }).click();
  await expect(app.getByLabel('Header 1 name')).toHaveValue('X-Only');
});

test('explains a bad curl command and keeps the request', async ({ app }) => {
  await url(app).fill('https://first.example/');
  await paste(app, `curl 'https://second.example/`);
  await expect(app.getByText('looks cut off')).toBeVisible();
  await expect(url(app)).toHaveValue('https://first.example/');
});

test('types headers into the empty row, and sends with the keyboard', async ({ app }) => {
  await url(app).fill(`${SERVER}/echo`);
  await app.getByLabel('Header 1 name').pressSequentially('X-One');
  await app.getByLabel('Header 1 value').pressSequentially('1');
  await app.getByLabel('Header 2 name').pressSequentially('X-Two');
  await app.getByLabel('Header 2 value').pressSequentially('2');
  await app.getByLabel('Send Header 2').uncheck();
  await app.keyboard.press('ControlOrMeta+Enter');
  const { headers } = await rawResponse(app);
  expect(headers['x-one']).toBe('1');
  expect(headers).not.toHaveProperty('x-two');
});

test('the keyboard shortcut sends the latest edit, even before the screen repaints', async ({ app }) => {
  await url(app).fill(`${SERVER}/echo?old`);
  await app.waitForTimeout(100);
  await url(app).evaluate(async (element: HTMLInputElement, value) => {
    element.value = value;
    element.dispatchEvent(new InputEvent('input', { bubbles: true }));
    // Enough for the app to take in the edit, but not for a repaint.
    for (let i = 0; i < 10; i++) await Promise.resolve();
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }));
  }, `${SERVER}/echo?new`);
  expect((await rawResponse(app)).path).toBe('/echo?new');
});

test('sends form-data with a file', async ({ app }) => {
  await url(app).fill(`${SERVER}/echo`);
  await app.getByLabel('Method').selectOption('POST');
  await app.getByRole('tab', { name: 'Body' }).click();
  await app.getByRole('radio', { name: 'form-data' }).check();
  await app.getByLabel('Field 1 name').fill('title');
  await app.getByLabel('Field 1 value').fill('Hello');
  await app.getByLabel('Field 2 name').fill('doc');
  await app.getByLabel('Field 2 type').selectOption('file');

  await send(app);
  await expect(app.getByText('Pick a file for "doc"')).toBeVisible();

  await app.getByLabel('Field 2 file').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('file text') });
  await send(app);
  expect((await rawResponse(app)).form).toEqual([
    { name: 'title', value: 'Hello' },
    { name: 'doc', fileName: 'a.txt', type: 'text/plain', size: 9, text: 'file text' },
  ]);
});

test('formats JSON, and points out mistakes', async ({ app }) => {
  await app.getByRole('tab', { name: 'Body' }).click();
  await app.getByRole('radio', { name: 'JSON' }).check();
  const body = app.getByRole('textbox', { name: 'Body' });
  await body.fill('{"id":9007199254740993');
  await expect(app.getByText('Invalid JSON')).toBeVisible();
  await body.fill('{"id":9007199254740993}');
  await app.getByRole('button', { name: 'Format' }).click();
  await expect(body).toHaveValue('{\n  "id": 9007199254740993\n}');
  await app.getByRole('radio', { name: 'None' }).check();
  await app.getByRole('radio', { name: 'JSON' }).check();
  await expect(body).toHaveValue('{\n  "id": 9007199254740993\n}');
});

test('cookie toggle lists and controls the browser cookies', async ({ app, context }) => {
  const page = await context.newPage();
  await page.goto(`${SERVER}/set-cookie`);
  await page.close();
  await url(app).fill(`${SERVER}/echo`);
  await app.getByRole('tab', { name: 'Cookies' }).click();
  await expect(app.locator('.cookies li')).toHaveText(['plain', 'httponly', 'lax', 'strict'], { useInnerText: true });
  await send(app);
  expect((await rawResponse(app)).cookies).toHaveLength(4);
  await app.getByLabel('Use browser cookies').uncheck();
  await send(app);
  await expect.poll(async () => (await rawResponse(app)).cookies).toEqual([]);
});

test('keeps the request after closing', async ({ app, context, extensionId }) => {
  await url(app).fill('https://kept.example/');
  await app.waitForTimeout(400);
  await app.close();
  const again = await context.newPage();
  await again.goto(`chrome-extension://${extensionId}/app.html`);
  await expect(url(again)).toHaveValue('https://kept.example/');
});

test('cancels a slow request', async ({ app }) => {
  await url(app).fill(`${SERVER}/slow`);
  await send(app);
  await app.getByRole('button', { name: 'Cancel' }).click();
  await expect(app.getByText('Cancelled.')).toBeVisible();
  await url(app).fill(`${SERVER}/status/404`);
  await send(app);
  await expect(app.getByText('404 Not Found')).toBeVisible();
});

test('shows the start of a loaded URL, and whole header names, in a narrow side panel', async ({ app }) => {
  await app.setViewportSize({ width: 400, height: 760 });
  const long = `${SERVER}/v1/customers/cus_7294/orders/ORD-2026-1042/items?expand=product,discounts`;
  await url(app).focus();
  await paste(app, `curl '${long}' -H 'Accept-Encoding: gzip' -H 'Accept-Language: en-US,en;q=0.9' -H 'Cache-Control: no-cache'`);
  await expect(url(app)).toHaveValue(long);
  expect(await url(app).evaluate((input: HTMLInputElement) => [input.scrollLeft, input.selectionStart])).toEqual([0, 0]);

  const cutNames = await app.evaluate(() =>
    [...document.querySelectorAll<HTMLInputElement>('input[aria-label$=" name"]')]
      .filter((input) => input.value && input.scrollWidth > input.clientWidth)
      .map((input) => input.value),
  );
  expect(cutNames).toEqual([]);
  await expect(app.getByLabel('Header 1 name')).toHaveAttribute('title', 'Accept-Encoding');
});

test('fits a narrow side panel', async ({ app }) => {
  await app.setViewportSize({ width: 320, height: 640 });
  await app.getByLabel('Method').selectOption('OPTIONS');
  await app.getByRole('tab', { name: 'Body' }).click();
  await app.getByRole('radio', { name: 'form-data' }).check();
  await app.getByLabel('Field 1 name').fill('document');
  await app.getByLabel('Field 1 type').selectOption('file');
  const cutOff = await app.evaluate(() =>
    [...document.querySelectorAll('button, select, input:not([type=file])')]
      .filter((element) => element.getBoundingClientRect().right > innerWidth)
      .map((element) => element.getAttribute('aria-label') ?? element.textContent),
  );
  expect(cutOff).toEqual([]);
});

test('explains a missing response', async ({ app }) => {
  await url(app).fill('localhost:9');
  await send(app);
  await expect(app.getByText('No response from localhost:9')).toBeVisible();
});

test('history lists sends, loads them without sending, and can be cleared', async ({ app }) => {
  await app.getByLabel('Header 1 name').fill('X-Kept');
  await app.getByLabel('Header 1 value').fill('yes');
  for (const path of ['echo', 'status/404', 'echo']) {
    await url(app).fill(`${SERVER}/${path}`);
    await send(app);
    await expect(app.locator('.status-line strong')).toHaveText(path === 'echo' ? '200 OK' : '404 Not Found');
  }
  await url(app).fill('localhost:9/down');
  await send(app);
  await expect(app.getByText('No response from')).toBeVisible();

  await app.getByRole('button', { name: 'History', exact: true }).click();
  await expect(app.locator('.list .url')).toHaveText(['localhost:9/down', 'localhost:4787/echo', 'localhost:4787/status/404']);
  await app.getByRole('button', { name: /^Delete GET localhost:9/ }).click();
  await app.getByLabel('Filter history').fill('404');
  await app.locator('.pick').click();
  await expect(url(app)).toHaveValue(`${SERVER}/status/404`);
  await expect(app.getByLabel('Header 1 value')).toHaveValue('yes');
  await expect(app.getByText('The response will appear here.')).toBeVisible();

  await app.getByRole('button', { name: 'History', exact: true }).click();
  await expect(app.locator('.list li')).toHaveCount(2);
  await app.getByRole('button', { name: 'Clear history' }).click();
  await app.getByRole('button', { name: 'Delete all 2' }).click();
  await expect(app.getByText('Nothing here yet.')).toBeVisible();
});

test.describe('JSON tree', () => {
  const row = (page: Page, text: string | RegExp) => page.getByRole('treeitem').filter({ hasText: text });

  test('collapses, opens to a depth, and shows paths', async ({ app }) => {
    await url(app).fill(`${SERVER}/big`);
    await send(app);
    await expect(row(app, /^items/)).toBeVisible();
    await app.getByRole('button', { name: '1', exact: true }).click();
    await expect(row(app, /^items/)).toHaveText('items: […] 30,000 items');
    await row(app, /^items/).click();
    await expect(row(app, /^0: /)).toHaveText('0: {…} 5 keys');
    await row(app, /^0: /).click();
    await row(app, /^owner/).click();
    await row(app, /^email/).click();
    await expect(app.locator('.path')).toHaveText('items[0].owner.email');
    await row(app, /^items/).click();
    await expect(app.getByRole('treeitem')).toHaveCount(3);
  });

  test('stays responsive with everything open', async ({ app }) => {
    await url(app).fill(`${SERVER}/big`);
    await send(app);
    await expect(row(app, /^items/)).toBeVisible();
    const ms = await app.evaluate(async () => {
      const start = performance.now();
      [...document.querySelectorAll<HTMLElement>('.depth button')].at(-1)!.click();
      await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
      return performance.now() - start;
    });
    console.log(`Opened 330,000 rows in ${Math.round(ms)} ms`);
    expect(ms).toBeLessThan(1500);
    expect(await app.getByRole('treeitem').count()).toBeLessThan(120);
    await app.getByRole('tree').focus();
    await app.keyboard.press('End');
    await expect(app.locator('.path')).toHaveText('items[29999].owner.active');
    await expect(app.locator('.row.selected')).toBeInViewport();
  });

  test('searches inside closed nodes', async ({ app }) => {
    await url(app).fill(`${SERVER}/big`);
    await send(app);
    await app.getByRole('searchbox').fill('Item 2999');
    await expect(app.locator('.matches')).toHaveText('1 of 11');
    await expect(app.locator('.path')).toHaveText('items[2999].name');
    await expect(app.locator('.row.selected')).toBeInViewport();
    await app.getByRole('button', { name: 'Next match' }).click();
    await expect(app.locator('.path')).toHaveText('items[29990].name');
    await expect(app.locator('.row.selected')).toBeInViewport();

    // Closing the node that holds the match doesn't stop the search from getting back to it.
    await app.getByRole('tree').focus();
    await app.keyboard.press('ArrowLeft');
    await app.keyboard.press('ArrowLeft');
    await expect(app.locator('.row.selected')).toHaveText('29990: {…} 5 keys');
    await app.getByRole('button', { name: 'Previous match' }).click();
    await app.getByRole('button', { name: 'Next match' }).click();
    await expect(app.locator('.row.selected')).toHaveText('name: "Item 29990"');
    await expect(app.locator('.row.selected')).toBeInViewport();
  });

  test('keeps nodes open that were clicked right after the response arrived', async ({ app }) => {
    await url(app).fill(`${SERVER}/big`);
    await send(app);
    await row(app, /^0: /).click();
    await app.waitForTimeout(400);
    await expect(row(app, /^0: /)).toHaveAttribute('aria-expanded', 'true');
  });

  test('keeps large numbers exact', async ({ app }) => {
    await url(app).fill(`${SERVER}/bigint`);
    await send(app);
    await expect(row(app, /^id/)).toHaveText('id: 9007199254740993');
  });

  test('falls back to raw text', async ({ app }) => {
    await url(app).fill(`${SERVER}/text`);
    await send(app);
    await expect(app.locator('.response pre')).toHaveText('just text');
    await expect(app.getByRole('tab', { name: 'Tree' })).toHaveCount(0);
  });
});
