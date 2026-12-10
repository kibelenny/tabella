import { describe, expect, it } from 'vitest';
import recorded from './fixtures/devtools-har.json';
import { fromHar, isApiCall, type HarEntry } from '../../src/core/har';

const entry = (request: Partial<HarEntry['request']>, type = 'fetch'): HarEntry => ({
  startedDateTime: '2026-01-01T00:00:00Z',
  time: 5,
  _resourceType: type,
  request: { method: 'GET', url: 'https://x.com/a', headers: [], ...request },
  response: { status: 200 },
});

describe('isApiCall', () => {
  it('keeps fetch and XHR, and drops the rest', () => {
    expect(isApiCall(entry({}, 'xhr'))).toBe(true);
    expect(isApiCall(entry({}, 'image'))).toBe(false);
    expect(isApiCall(entry({ method: 'OPTIONS' }))).toBe(false);
    expect(isApiCall(entry({ url: 'data:text/plain,x' }))).toBe(false);
  });
});

describe('fromHar', () => {
  it('imports a JSON call, without the captured cookie', () => {
    const { request, warnings } = fromHar(
      entry({
        method: 'POST',
        headers: [
          { name: ':authority', value: 'x.com' },
          { name: 'authorization', value: 'Bearer t' },
          { name: 'cookie', value: 'old=1' },
          { name: 'content-type', value: 'application/json' },
          { name: 'sec-fetch-mode', value: 'cors' },
        ],
        postData: { mimeType: 'application/json', text: '{"a":1}' },
      }),
    );
    expect(request).toEqual({
      method: 'POST',
      url: 'https://x.com/a',
      useBrowserCookies: true,
      headers: [
        { name: 'authorization', value: 'Bearer t', enabled: true },
        { name: 'sec-fetch-mode', value: 'cors', enabled: false },
      ],
      body: { type: 'json', text: '{"a":1}' },
    });
    expect(warnings).toEqual([]);
  });

  describe('with records captured from real DevTools', () => {
    const [json, form, urlencoded] = recorded as HarEntry[];
    const enabled = (entry: HarEntry) => fromHar(entry).request.headers.filter((h) => h.enabled).map((h) => h.name);

    it('reads JSON', () => {
      expect(isApiCall(json!)).toBe(true);
      expect(fromHar(json!).request.body).toEqual({ type: 'json', text: '{"a":1}' });
      expect(enabled(json!)).toEqual(['Accept', 'Accept-Language', 'Origin', 'Referer', 'User-Agent', 'X-A']);
    });

    it.each([false, true])('reads form-data and urlencoded (text left out: %s)', (leaveOut) => {
      const body = (entry: HarEntry) => {
        const postData = { ...entry.request.postData };
        if (leaveOut) delete postData.text;
        return fromHar({ ...entry, request: { ...entry.request, postData } }).request.body;
      };
      expect(body(form!)).toMatchObject({ type: 'form-data', fields: [{ name: 't', value: 'x', kind: 'text' }, { name: 'f', kind: 'file' }] });
      expect(body(urlencoded!)).toEqual({ type: 'urlencoded', fields: [{ name: 'q', value: 'a b', enabled: true }] });
    });
  });

  it('uses params when there is no text', () => {
    const { request } = fromHar(
      entry({
        method: 'POST',
        headers: [{ name: 'Content-Type', value: 'multipart/form-data; boundary=x' }],
        postData: { mimeType: 'multipart/form-data; boundary=x', params: [{ name: 'a', value: '1' }, { name: 'f', fileName: 'c.png' }] },
      }),
    );
    expect(request.headers).toEqual([]);
    expect(request.body).toMatchObject({ type: 'form-data', fields: [{ name: 'a', value: '1' }, { name: 'f', kind: 'file', fileName: 'c.png' }] });
  });

  it('warns when DevTools left the body out', () => {
    const headers = [{ name: 'content-length', value: '20' }];
    expect(fromHar(entry({ method: 'POST', headers })).warnings.join()).toContain('body');
  });
});
