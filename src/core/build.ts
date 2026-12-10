import { activeFields, sameName, type ApiRequest } from './request';

/** Headers that fetch refuses to set, but a declarativeNetRequest rule can. */
const RULE_ONLY = /^(cookie|origin|referer|user-agent|accept-encoding|accept-charset|dnt|date|via|te|sec-.*|proxy-.*|access-control-request-.*)$/i;

/** Headers that only the browser's network stack controls. */
const IMPOSSIBLE = /^(host|content-length|connection|keep-alive|transfer-encoding|upgrade|trailer|expect)$/i;

export type BuiltRequest = {
  url: string;
  init: { method: string; headers: [string, string][]; body?: BodyInit; credentials: RequestCredentials };
  ruleHeaders: { name: string; value: string }[];
  notes: string[];
};

export class RequestError extends Error {}

/** The permission Chrome grants for a URL. Ports can't be told apart, so all ports of a host are covered. */
export function originPattern(url: string): string {
  const { protocol, hostname } = new URL(url);
  return `${protocol}//${hostname}/*`;
}

export function normalizeUrl(input: string): string {
  const text = input.trim();
  if (!text) throw new RequestError('Enter a URL first.');
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  const isLocal = /^(localhost|\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:]+\])(?=[:/?#]|$)/i.test(text);
  let url: URL;
  try {
    url = new URL(hasScheme ? text : `${isLocal ? 'http' : 'https'}://${text}`);
  } catch {
    throw new RequestError(`"${text}" is not a valid URL.`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new RequestError(`Only http and https URLs can be sent, not ${url.protocol}//`);
  }
  if (url.username || url.password) {
    throw new RequestError('Browsers refuse URLs containing a username or password. Use an Authorization header.');
  }
  url.hash = '';
  return url.href;
}

export function buildRequest(request: ApiRequest): BuiltRequest {
  const url = normalizeUrl(request.url);
  const method = request.method.trim().toUpperCase() || 'GET';
  if (!/^[!#$%&'*+.^_`|~0-9A-Z-]+$/.test(method)) throw new RequestError(`"${method}" is not a valid method.`);
  if (/^(CONNECT|TRACE|TRACK)$/.test(method)) throw new RequestError(`Browsers don't allow ${method} requests.`);

  const notes: string[] = [];
  const headers: [string, string][] = [];
  const rules = new Map<string, { name: string; value: string }>();
  const { body, contentType } = buildBody(request, notes);

  for (const row of activeFields(request.headers)) {
    const name = row.name.trim();
    const value = row.value.trim();
    if (!/^[!#$%&'*+.^_`|~0-9a-z-]+$/i.test(name)) throw new RequestError(`"${name}" is not a valid header name.`);
    if (/[^\t\x20-\x7e\x80-\xff]/.test(value)) {
      throw new RequestError(`The value of ${name} contains characters that aren't allowed in a header.`);
    }

    if (IMPOSSIBLE.test(name)) {
      notes.push(`${name} was not sent: the browser controls it.`);
    } else if (sameName(name, 'cookie') && request.useBrowserCookies) {
      notes.push('The Cookie header was not sent, because "Use browser cookies" is on.');
    } else if (sameName(name, 'content-type') && request.body.type === 'form-data') {
      notes.push('Your Content-Type was not sent: for form-data the browser has to set it.');
    } else if (RULE_ONLY.test(name)) {
      const key = name.toLowerCase();
      const previous = rules.get(key);
      const separator = key === 'cookie' ? '; ' : ', ';
      rules.set(key, { name: key, value: previous ? previous.value + separator + value : value });
    } else {
      headers.push([name, value]);
    }
  }

  if (contentType && !headers.some(([name]) => sameName(name, 'content-type'))) {
    headers.push(['Content-Type', contentType]);
  }

  let sentBody = body;
  if (body !== undefined && (method === 'GET' || method === 'HEAD')) {
    notes.push(`The body was not sent: browsers don't allow one with ${method}.`);
    sentBody = undefined;
  }

  return {
    url,
    init: {
      method,
      headers,
      credentials: request.useBrowserCookies ? 'include' : 'omit',
      ...(sentBody !== undefined && { body: sentBody }),
    },
    ruleHeaders: [...rules.values()],
    notes,
  };
}

function buildBody({ body }: ApiRequest, notes: string[]): { body?: BodyInit; contentType?: string } {
  switch (body.type) {
    case 'none':
      return {};
    case 'json':
      return body.text.trim() ? { body: encode(body.text), contentType: 'application/json' } : {};
    case 'raw':
      return body.text ? { body: encode(body.text) } : {};
    case 'urlencoded': {
      const params = new URLSearchParams(activeFields(body.fields).map((f) => [f.name, f.value]));
      return { body: encode(params.toString()), contentType: 'application/x-www-form-urlencoded' };
    }
    case 'form-data': {
      const form = new FormData();
      for (const row of activeFields(body.fields)) {
        if (row.kind === 'file') {
          if (!row.file) throw new RequestError(`Pick a file for "${row.name}", or switch that row off.`);
          const file = row.contentType ? new Blob([row.file], { type: row.contentType }) : row.file;
          form.append(row.name, file, row.fileName || row.file.name);
        } else if (row.contentType) {
          notes.push(`The content type of "${row.name}" was not sent: browsers only allow one on files.`);
          form.append(row.name, row.value);
        } else {
          form.append(row.name, row.value);
        }
      }
      return { body: form };
    }
  }
}

/** Sending bytes stops fetch from adding a text/plain Content-Type of its own. */
const encode = (text: string) => new TextEncoder().encode(text);
