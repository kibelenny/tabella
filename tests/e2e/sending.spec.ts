import { expect, SERVER, test } from './fixtures';

const ALL_COOKIES = ['httponly=1', 'lax=1', 'plain=1', 'strict=1'];
const cookieHeader = [{ name: 'Cookie', value: 'manual=yes; other=2', enabled: true }];

test.describe('cookies', () => {
  test.beforeEach(async ({ context }) => {
    const page = await context.newPage();
    await page.goto(`${SERVER}/set-cookie`);
    await page.close();
  });

  test('on: sends every browser cookie, including HttpOnly and SameSite=Strict', async ({ sendRaw }) => {
    for (const method of ['GET', 'POST']) {
      const { echo } = await sendRaw({ method, url: `${SERVER}/echo` });
      expect(echo.cookies).toEqual(ALL_COOKIES);
    }
  });

  test('on: ignores a Cookie row and says so', async ({ sendRaw }) => {
    const { echo, notes } = await sendRaw({ url: `${SERVER}/echo`, headers: cookieHeader });
    expect(echo.cookies).toEqual(ALL_COOKIES);
    expect(notes.join()).toContain('Cookie header was not sent');
  });

  test('off: sends no cookies', async ({ sendRaw }) => {
    const { echo } = await sendRaw({ url: `${SERVER}/echo`, useBrowserCookies: false });
    expect(echo.headers).not.toHaveProperty('cookie');
  });

  test('off: sends exactly the Cookie row', async ({ sendRaw }) => {
    const { echo } = await sendRaw({ url: `${SERVER}/echo`, useBrowserCookies: false, headers: cookieHeader });
    expect(echo.headers.cookie).toBe('manual=yes; other=2');
  });

  test('a Cookie row does not carry over to the next send', async ({ sendRaw }) => {
    await sendRaw({ url: `${SERVER}/echo`, useBrowserCookies: false, headers: cookieHeader });
    const { echo } = await sendRaw({ url: `${SERVER}/echo`, useBrowserCookies: false });
    expect(echo.headers).not.toHaveProperty('cookie');
  });

  test('a Cookie row is not passed on to a redirect target', async ({ sendRaw }) => {
    const { echo, finalUrl } = await sendRaw({
      url: `${SERVER}/redirect`,
      useBrowserCookies: false,
      headers: cookieHeader,
    });
    expect(finalUrl).toBe('http://127.0.0.1:4787/echo');
    expect(echo.headers).not.toHaveProperty('cookie');
  });
});

test.describe('headers', () => {
  test('removes the chrome-extension Origin', async ({ app, sendRaw }) => {
    // What Chrome does on its own, before send() has installed the rule.
    const before = await app.evaluate(async (url) => (await fetch(url, { method: 'POST' })).json(), `${SERVER}/echo`);
    expect(before.headers.origin).toMatch(/^chrome-extension:/);

    const { echo } = await sendRaw({ method: 'POST', url: `${SERVER}/echo` });
    expect(echo.headers).not.toHaveProperty('origin');
  });

  test('sends headers that fetch refuses to set', async ({ sendRaw }) => {
    const { echo } = await sendRaw({
      method: 'POST',
      url: `${SERVER}/echo?q=a^b|c*d&x=É`,
      headers: [
        { name: 'Origin', value: 'https://app.example.com', enabled: true },
        { name: 'Referer', value: 'https://app.example.com/page', enabled: true },
        { name: 'User-Agent', value: 'my-agent/1.0', enabled: true },
        { name: 'X-Custom', value: 'yes', enabled: true },
        { name: 'X-Off', value: 'no', enabled: false },
      ],
    });
    expect(echo.headers).toMatchObject({
      origin: 'https://app.example.com',
      referer: 'https://app.example.com/page',
      'user-agent': 'my-agent/1.0',
      'x-custom': 'yes',
    });
    expect(echo.headers).not.toHaveProperty('x-off');
  });

  test('simultaneous sends from two windows keep their own headers', async ({ app, context, extensionId }) => {
    const second = await context.newPage();
    await second.goto(`chrome-extension://${extensionId}/app.html`);
    const run = (page: typeof app, agent: string) =>
      page.evaluate(
        async ([url, value]) => {
          const response = await (globalThis as any).__send({
            method: 'GET',
            url,
            headers: [{ name: 'User-Agent', value, enabled: true }],
            useBrowserCookies: false,
            body: { type: 'none' },
          });
          return JSON.parse(await response.body.text()).headers['user-agent'];
        },
        [`${SERVER}/echo`, agent] as const,
      );
    const agents = Array.from({ length: 10 }, (_, i) => `agent-${i}`);
    expect(await Promise.all(agents.map((agent, i) => run(i % 2 ? second : app, agent)))).toEqual(agents);
  });
});

test.describe('bodies', () => {
  test('JSON gets a Content-Type, raw does not', async ({ sendRaw }) => {
    const json = await sendRaw({ method: 'POST', url: `${SERVER}/echo`, body: { type: 'json', text: '{"a":1}' } });
    expect(json.echo.body).toBe('{"a":1}');
    expect(json.echo.headers['content-type']).toBe('application/json');

    const raw = await sendRaw({ method: 'POST', url: `${SERVER}/echo`, body: { type: 'raw', text: 'hi' } });
    expect(raw.echo.body).toBe('hi');
    expect(raw.echo.headers).not.toHaveProperty('content-type');
  });

  test('GET with a body is sent without it, with a note', async ({ sendRaw }) => {
    const { echo, notes } = await sendRaw({ url: `${SERVER}/echo`, body: { type: 'json', text: '{}' } });
    expect(echo.body).toBe('');
    expect(notes.join()).toContain('body was not sent');
  });
});
