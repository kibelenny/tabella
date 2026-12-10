import { describe, expect, it } from 'vitest';
import { buildRequest, normalizeUrl, originPattern } from '../../src/core/build';
import { emptyRequest, field, type ApiRequest } from '../../src/core/request';

const build = (partial: Partial<ApiRequest>) => buildRequest({ ...emptyRequest(), url: 'https://x.com', ...partial });

describe('normalizeUrl', () => {
  it.each([
    ['localhost:3000/a', 'http://localhost:3000/a'],
    ['192.168.1.5:80/a', 'http://192.168.1.5/a'],
    ['[::1]:8080', 'http://[::1]:8080/'],
    ['localhost.example.com', 'https://localhost.example.com/'],
    [' api.example.com/a b#frag ', 'https://api.example.com/a%20b'],
    ['http://x.com', 'http://x.com/'],
  ])('%j becomes %j', (input, url) => expect(normalizeUrl(input)).toBe(url));

  it.each(['', 'ftp://x.com', 'https://me:pw@x.com', 'http://'])('rejects %j', (url) =>
    expect(() => normalizeUrl(url)).toThrow(),
  );
});

it('asks for access to one host', () => {
  expect(originPattern('https://api.example.com:8443/a?b')).toBe('https://api.example.com/*');
});

describe('buildRequest', () => {
  it('lets your own Content-Type win', () => {
    const headers = [field('content-type', 'application/merge-patch+json')];
    expect(build({ method: 'PATCH', headers, body: { type: 'json', text: '{}' } }).init.headers).toEqual([
      ['content-type', 'application/merge-patch+json'],
    ]);
  });

  it('joins repeated Cookie rows', () => {
    const headers = [field('Cookie', 'a=1'), field('cookie', 'b=2')];
    expect(build({ headers, useBrowserCookies: false }).ruleHeaders).toEqual([{ name: 'cookie', value: 'a=1; b=2' }]);
  });

  it('says which headers the browser controls', () => {
    expect(build({ headers: [field('Host', 'y.com')] }).notes.join()).toContain('Host was not sent');
  });

  it('skips rows that are off or have no name', () => {
    const fields = [field('a', '1'), field('b', '2', false), field('', '3')];
    const body = build({ method: 'POST', body: { type: 'urlencoded', fields } }).init.body as Uint8Array;
    expect(new TextDecoder().decode(body)).toBe('a=1');
  });

  it('asks for a missing file', () => {
    const fields = [{ ...field('doc', ''), kind: 'file' as const }];
    expect(() => build({ method: 'POST', body: { type: 'form-data', fields } })).toThrow('Pick a file for "doc"');
  });

  it.each([field('bad name', 'x'), field('X-A', 'emoji 🙂'), field('X-A', 'two\nlines')])('rejects header %j', (header) =>
    expect(() => build({ headers: [header] })).toThrow(),
  );
});
