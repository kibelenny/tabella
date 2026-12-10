import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { resolve } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { buildRequest } from '../../src/core/build';
import { toCurl } from '../../src/core/curl/export';
import { parseCurl } from '../../src/core/curl/parse';

/** Runs commands through bash and curl, and checks that our version reaches the server looking the same. */
const URL_ = 'http://localhost:4788/echo';
let server: ChildProcess;

beforeAll(async () => {
  server = spawn('node', [resolve(import.meta.dirname, '../server.mjs')], { env: { ...process.env, PORT: '4788' } });
  await new Promise((ready) => server.stdout!.once('data', ready));
});
afterAll(() => void server.kill());

const viaCurl = (command: string) => JSON.parse(execFileSync('bash', ['-c', command], { encoding: 'utf8', stdio: 'pipe' }));

async function viaExtension(command: string) {
  const { url, init, ruleHeaders } = buildRequest(parseCurl(command).request);
  const headers = [...init.headers, ...ruleHeaders.map((h) => [h.name, h.value] as [string, string])];
  return (await fetch(url, { ...init, headers })).json();
}

/** Keeps what the request means, and drops what each client adds by itself. */
function comparable(echo: any) {
  const { authorization, cookie, referer, 'x-a': xa, 'content-type': type } = echo.headers;
  const isForm = type === 'application/x-www-form-urlencoded';
  return {
    method: echo.method,
    path: echo.path.replaceAll('+', '%20').replace(/%[0-9a-f]{2}/gi, (code: string) => code.toUpperCase()),
    headers: { authorization, cookie, referer, xa, type: type?.replace(/boundary=.*/, '') },
    body: isForm && !/^[{[]/.test(echo.body) ? [...new URLSearchParams(echo.body)] : echo.body,
    form: echo.form,
  };
}

it.each([
  `curl -s ${URL_}`,
  `curl -s ${URL_}?a=1\\&b=2 -H 'X-A: one' -u 'jo:s3cret:é'`,
  `curl -s -X PUT ${URL_} -H 'Content-Type: application/json' --data-raw $'{"a":"it\\'s \\x21 \\\\\\\\ ok"}'`,
  `curl -s ${URL_} -d a=1 -d b=two --data-urlencode 'c=x y&z=é'`,
  `curl -s ${URL_} -d '{"a":1}'`,
  `curl -s -G ${URL_} -d a=1 --data-urlencode 'q=x/y&z'`,
  `curl -s ${URL_} -b 'a=1; b=2' -e http://ref.example/`,
  `curl -s ${URL_} -F 'a=1' -F 'b="x;y"' --form-string 'c=@not-a-file;type=z'`,
  `curl -s ${URL_} -H "X-A: a \\"quoted\\" \\\\ value" -d "line1\nline2"`,
  `curl -s ${URL_} -H 'Content-Type:' -d raw`,
])('matches real curl: %s', async (command) => {
  const expected = comparable(viaCurl(command));
  expect(comparable(await viaExtension(command))).toEqual(expected);
  expect(comparable(viaCurl(toCurl(parseCurl(command).request).replace('curl ', 'curl -s ')))).toEqual(expected);
});
