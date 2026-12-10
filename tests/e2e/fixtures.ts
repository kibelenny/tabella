import { resolve } from 'node:path';
import { test as base, chromium, type BrowserContext, type Page } from '@playwright/test';
import type { ApiRequest } from '../../src/core/request';

export const SERVER = 'http://localhost:4787';
const extension = resolve(import.meta.dirname, '../../dist-test');

export type Echo = {
  method: string;
  path: string;
  headers: Record<string, string>;
  cookies: string[];
  body?: string;
  form?: { name: string; value?: string; fileName?: string; type?: string; size?: number; text?: string }[];
};

type Fixtures = {
  context: BrowserContext;
  extensionId: string;
  app: Page;
  /** Calls the extension's send() directly and returns what the server received. */
  sendRaw: (request: Partial<ApiRequest>) => Promise<{ echo: Echo; notes: string[]; finalUrl?: string }>;
};

export const test = base.extend<Fixtures>({
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    });
    await use(context);
    await context.close();
  },
  extensionId: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    await use(new URL(worker.url()).host);
  },
  app: async ({ context, extensionId }, use) => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/app.html`);
    await use(page);
  },
  sendRaw: async ({ app }, use) => {
    await use((request) =>
      app.evaluate(async (partial) => {
        const base = { method: 'GET', url: '', headers: [], useBrowserCookies: true, body: { type: 'none' } };
        const response = await (globalThis as any).__send({ ...base, ...partial });
        return { echo: JSON.parse(await response.body.text()), notes: response.notes, finalUrl: response.finalUrl };
      }, request),
    );
  },
});

export const expect = test.expect;
