import { expect, SERVER, test } from './fixtures';

test('lists API calls and hands one to the app', async ({ app, context, extensionId }) => {
  const panel = await context.newPage();
  await panel.addInitScript((server) => {
    const call = (method: string, path: string, type: string, postData?: object) => ({
      startedDateTime: new Date().toISOString(),
      time: 12,
      _resourceType: type,
      request: { method, url: server + path, headers: [{ name: 'X-From', value: 'page' }, { name: 'Content-Type', value: 'application/json' }], postData },
      response: { status: 200 },
    });
    Object.defineProperty(chrome, 'devtools', {
      value: {
        inspectedWindow: { tabId: -1 },
        network: {
          getHAR: (done: (log: object) => void) => done({ entries: [call('GET', '/early', 'xhr'), call('GET', '/logo.png', 'image')] }),
          onRequestFinished: {
            addListener: (listener: (entry: object) => void) =>
              setTimeout(() => listener(call('POST', '/echo', 'fetch', { mimeType: 'application/json', text: '{"a":1}' })), 50),
            removeListener: () => {},
          },
        },
      },
    });
  }, SERVER);
  await panel.goto(`chrome-extension://${extensionId}/panel.html`);
  await expect(panel.locator('.list .url')).toHaveText(['localhost:4787/echo', 'localhost:4787/early']);

  // The made-up tab can't show a side panel, so this also covers opening a tab instead.
  const opened = context.waitForEvent('page');
  await panel.getByRole('button', { name: /^Use POST/ }).click();
  const tab = await opened;
  await expect(tab.getByText('Loaded from DevTools.')).toBeVisible();
  await expect(tab.getByRole('textbox', { name: 'URL' })).toHaveValue(`${SERVER}/echo`);
  await expect(tab.getByRole('textbox', { name: 'Body' })).toHaveValue('{"a":1}');
  await tab.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(tab.getByRole('treeitem').filter({ hasText: 'x-from' })).toHaveText('x-from: "page"');
  await app.close();
});
