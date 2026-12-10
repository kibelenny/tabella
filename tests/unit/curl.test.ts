import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { toCurl } from '../../src/core/curl/export';
import { CurlError, parseCurl } from '../../src/core/curl/parse';
import { tokenize } from '../../src/core/curl/tokenize';
import type { ApiRequest } from '../../src/core/request';

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, 'fixtures', name), 'utf8');
const headersOf = (request: ApiRequest, enabled = true) =>
  Object.fromEntries(request.headers.filter((h) => h.enabled === enabled).map((h) => [h.name.toLowerCase(), h.value]));

describe('tokenize', () => {
  it.each([
    [`a 'b c' "d e"`, ['a', 'b c', 'd e']],
    [`a'b'"c"d`, ['abcd']],
    [`'it'\\''s'`, ["it's"]],
    [`"a \\"b\\" \\n \\\\"`, ['a "b" \\n \\']],
    [`$'tab\\t nl\\n q\\' u\\u0021 x\\x41 o\\101'`, ["tab\t nl\n q' u! xA oA"]],
    [`a \\\n b \\\r\n c`, ['a', 'b', 'c']],
    [`a \\  \n b`, ['a', 'b']],
    [`a '' ""`, ['a', '', '']],
    [`http://x/?a=1&b=2`, ['http://x/?a=1&b=2']],
  ])('%j', (input, words) => expect(tokenize(input).words).toEqual(words));

  it('stops where the command ends', () => {
    expect(tokenize('a b | jq .')).toMatchObject({ words: ['a', 'b'], rest: '| jq .' });
    expect(tokenize('a b; c')).toMatchObject({ words: ['a', 'b'], rest: '; c' });
    expect(tokenize('a b 2>/dev/null')).toMatchObject({ words: ['a', 'b'] });
    expect(tokenize('a b\nc d')).toMatchObject({ words: ['a', 'b'], rest: 'c d' });
    expect(tokenize('a b\n  -c d').words).toEqual(['a', 'b', '-c', 'd']);
  });

  it('reports variables outside single quotes', () => {
    expect(tokenize(`"$TOKEN" \${HOST}/x '$NOT'`).expansions).toEqual(['$TOKEN', '${HOST}']);
  });
});

describe('parseCurl', () => {
  it('imports a DevTools JSON request', () => {
    const { request, warnings } = parseCurl(fixture('devtools-json.txt'));
    expect(request).toMatchObject({
      method: 'POST',
      url: 'https://api.example.com/v1/loans?status=active&page=2',
      useBrowserCookies: false,
      body: { type: 'json', text: `{"note":"it's here!","amount":1500,"path":"C:\\\\x"}` },
    });
    expect(headersOf(request)).toMatchObject({
      authorization: 'Bearer eyJhbGciOi.abc.def',
      cookie: 'session=abc123; theme=dark',
      origin: 'https://app.example.com',
    });
    expect(Object.keys(headersOf(request, false))).toEqual(['priority', 'sec-ch-ua', 'sec-ch-ua-mobile', 'sec-fetch-mode']);
    expect(warnings).toEqual([]);
  });

  it('turns a DevTools multipart body into rows', () => {
    const { request } = parseCurl(fixture('devtools-multipart.txt'));
    expect(request.headers).toEqual([]);
    expect(request.body).toEqual({
      type: 'form-data',
      fields: [
        { name: 'title', value: 'My file\r\nsecond line', enabled: true, kind: 'text' },
        { name: 'doc', value: '', enabled: true, kind: 'file', fileName: 'id.png', contentType: 'image/png' },
      ],
    });
  });

  it.each([
    ['curl x.com', 'GET'],
    ['curl x.com -d a=1', 'POST'],
    ['curl x.com -F a=1', 'POST'],
    ['curl x.com -G -d a=1', 'GET'],
    ['curl -I x.com', 'HEAD'],
    ['curl -XPUT x.com -d a=1', 'PUT'],
    ['curl -sSLXDELETE x.com', 'DELETE'],
    ['curl -X patch x.com', 'PATCH'],
  ])('method of %j is %s', (command, method) => expect(parseCurl(command).request.method).toBe(method));

  it('builds the URL the way curl does', () => {
    const url = (command: string) => parseCurl(command).request.url;
    expect(url('curl example.com/a')).toBe('http://example.com/a');
    expect(url('curl -G "x.com/?z=0" -d a=1 --data-urlencode "q=a b&c"')).toBe('http://x.com/?z=0&a=1&q=a%20b%26c');
    expect(url('curl --url https://x.com#frag')).toBe('https://x.com');
  });

  it('moves credentials into an Authorization header', () => {
    const basic = `Basic ${btoa('me:p@ss')}`;
    expect(headersOf(parseCurl('curl -u me:p@ss x.com').request).authorization).toBe(basic);
    const fromUrl = parseCurl('curl https://me:p%40ss@x.com/a').request;
    expect(headersOf(fromUrl).authorization).toBe(basic);
    expect(fromUrl.url).toBe('https://x.com/a');
  });

  it('picks the body type', () => {
    const body = (command: string) => parseCurl(command).request.body;
    expect(body('curl x.com -d a=1 -d "b=x+y"')).toEqual({
      type: 'urlencoded',
      fields: [{ name: 'a', value: '1', enabled: true }, { name: 'b', value: 'x y', enabled: true }],
    });
    expect(body(`curl x.com --json '{"a":1}'`)).toEqual({ type: 'json', text: '{"a":1}' });
    expect(body(`curl x.com -H 'Content-Type: application/vnd.api+json' -d '{}'`).type).toBe('json');
    expect(body(`curl x.com -H 'Content-Type: text/xml' -d '<a b="1"/>'`)).toEqual({ type: 'raw', text: '<a b="1"/>' });
  });

  it('keeps JSON sent without a JSON Content-Type faithful, and warns', () => {
    const { request, warnings } = parseCurl(`curl x.com -d '{"a":"b=c"}'`);
    expect(request.body.type).toBe('raw');
    expect(headersOf(request)['content-type']).toBe('application/x-www-form-urlencoded');
    expect(warnings.join()).toContain('looks like JSON');
  });

  it('reads -F fields', () => {
    const { request } = parseCurl(
      `curl x.com -F 'a=1;2' -F 'f=@/tmp/cat.png;type=image/png' -F 'g=@x.txt;filename=y.txt' -F 'q="a;type=b"' --form-string 's=@x;type=y'`,
    );
    expect(request.body).toMatchObject({
      type: 'form-data',
      fields: [
        { name: 'a', value: '1;2', kind: 'text' },
        { name: 'f', kind: 'file', fileName: 'cat.png', contentType: 'image/png' },
        { name: 'g', kind: 'file', fileName: 'y.txt' },
        { name: 'q', value: 'a;type=b', kind: 'text' },
        { name: 's', value: '@x;type=y', kind: 'text' },
      ],
    });
  });

  it('leaves browser cookies on unless the command has its own', () => {
    expect(parseCurl('curl x.com').request.useBrowserCookies).toBe(true);
    expect(parseCurl('curl x.com -b a=1').request.useBrowserCookies).toBe(false);
    expect(parseCurl(`curl x.com -H 'cookie: a=1'`).request.useBrowserCookies).toBe(false);
  });

  it.each([
    [`curl x.com -H "Authorization: Bearer $TOKEN"`, '$TOKEN'],
    ['curl x.com | jq .', '| jq .'],
    ['curl x.com -d @body.json', 'body.json'],
    ['curl x.com --proxy http://p:1', '--proxy'],
    ['curl x.com --made-up', '--made-up'],
    ['curl x.com y.com', 'more than one URL'],
    ['curl x.com -b jar.txt', 'jar.txt'],
    ['curl x.com --next y.com', '--next'],
    [`curl x.com -H 'Host: other.com'`, 'Host'],
  ])('warns about %j', (command, text) => expect(parseCurl(command).warnings.join()).toContain(text));

  it.each(['curl -sSkLi --compressed -o out.txt -m 10 x.com'])('stays quiet about %j', (command) => {
    const { request, warnings } = parseCurl(command);
    expect(warnings).toEqual([]);
    expect(request.url).toBe('http://x.com');
  });

  it.each([
    ['wget x.com', 'not a curl'],
    ['curl -s', 'no URL'],
    [`curl 'x.com`, 'cut off'],
    ['curl x.com -H', 'cut off'],
    ['curl ^"https://x.com^" ^\n -H ^"a: b^"', 'Windows'],
    ['curl "https://x.com" ^\r\n -H "a: b"', 'Windows'],
  ])('rejects %j', (command, message) => {
    expect(() => parseCurl(command)).toThrow(CurlError);
    expect(() => parseCurl(command)).toThrow(message);
  });
});

describe('toCurl', () => {
  it('never includes browser cookies', () => {
    const request = parseCurl(`curl https://x.com -b a=1`).request;
    expect(toCurl(request)).toContain('a=1');
    expect(toCurl({ ...request, useBrowserCookies: true })).not.toContain('a=1');
  });

  it.each([
    `curl https://x.com/`,
    `curl -I https://x.com/`,
    `curl -X DELETE https://x.com/a`,
    `curl https://x.com/ -d a=1 -d 'b=x y&c=%26'`,
    `curl https://x.com/ -H 'X-A: it'\\''s' -H 'X-Empty;' --json '{"a":"it'\\''s\n\\\\n"}'`,
    `curl https://x.com/ -H 'Content-Type:' -d raw`,
    `curl https://x.com/ -H 'Content-Type: text/plain' -d '@'`.replace("'@'", "'a@b'"),
    `curl https://x.com/ -F a=1 --form-string 'b=@x;type=y' -F 'f=@c.png;type=image/png' -F 'j="{\\"a\\":1}";type=application/json'`,
    `curl -g 'https://x.com/?a[]=1&b={c}'`,
  ])('survives a round trip: %s', (command) => {
    const { request } = parseCurl(command);
    expect(parseCurl(toCurl(request))).toEqual({ request, warnings: [] });
  });
});
