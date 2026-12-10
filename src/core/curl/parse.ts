import { importBody } from '../body-import';
import { importedHeader } from '../managed-headers';
import { emptyRequest, field, sameName, type ApiRequest, type Field, type FormField } from '../request';
import { IGNORED, IGNORED_WITH_VALUE, SHORT, UNSUPPORTED_WITH_VALUE, USED_WITH_VALUE } from './flags';
import { tokenize } from './tokenize';

export class CurlError extends Error {}

export const looksLikeCurl = (text: string) => /^\s*(\$\s+)?curl(\.exe)?\s/i.test(text);

export function parseCurl(input: string): { request: ApiRequest; warnings: string[] } {
  if (!looksLikeCurl(input)) throw new CurlError('This is not a curl command.');
  if (/^\s*curl(\.exe)?\s+\^"/i.test(input) || /^[^\n]*\s\^\r?\n/.test(input)) {
    throw new CurlError('This is the Windows cmd format. In DevTools, choose "Copy as cURL (bash)" instead.');
  }

  let tokens;
  try {
    tokens = tokenize(input.replace(/^\s*\$\s+/, ''));
  } catch (error) {
    throw new CurlError(`The command looks cut off. ${(error as Error).message}`);
  }

  const warnings: string[] = [];
  const warn = (text: string) => void (warnings.includes(text) || warnings.push(text));
  if (tokens.expansions.length > 0) {
    warn(`Shell variables are not filled in. Replace ${tokens.expansions.join(', ')} yourself.`);
  }
  if (tokens.rest) warn(`Ignored everything after the curl command: ${shorten(tokens.rest)}`);

  let method = '';
  let get = false;
  let head = false;
  let json = false;
  let unreadableFile = false;
  const urls: string[] = [];
  const query: string[] = [];
  const data: string[] = [];
  const form: FormField[] = [];
  const headers: Field[] = [];
  const removed = new Set<string>();

  const isSet = (name: string) => removed.has(name) || headers.some((h) => sameName(h.name, name));

  const fileWarning = (path: string) => {
    unreadableFile = true;
    warn(`The extension can't read ${path || 'the file'} from your disk. Paste its contents into the body.`);
  };

  const apply = (flag: string, value: string) => {
    switch (flag) {
      case 'request':
        method = value.toUpperCase();
        break;
      case 'url':
        urls.push(value);
        break;
      case 'url-query':
        query.push(value.startsWith('+') ? value.slice(1) : urlencodeData(value));
        break;
      case 'header': {
        if (value.startsWith('@')) return warn(`Headers in the file ${value.slice(1)} were not imported.`);
        const colon = value.indexOf(':');
        if (colon < 0) {
          if (value.trimEnd().endsWith(';')) headers.push(field(value.trim().slice(0, -1), ''));
          return;
        }
        const name = value.slice(0, colon).trim();
        const content = value.slice(colon + 1).trim();
        if (!content) removed.add(name.toLowerCase());
        else if (name) headers.push(importedHeader(name, content));
        break;
      }
      case 'json':
        json = true;
      // falls through
      case 'data':
      case 'data-ascii':
      case 'data-binary':
        if (value.startsWith('@')) fileWarning(value.slice(1));
        else data.push(value);
        break;
      case 'data-raw':
        data.push(value);
        break;
      case 'data-urlencode':
        if (/^[^=]*@/.test(value)) fileWarning(value.slice(value.indexOf('@') + 1));
        else data.push(urlencodeData(value));
        break;
      case 'form':
        form.push(parseFormField(value, warn));
        break;
      case 'form-string': {
        const [name, text] = splitOnce(value, '=');
        form.push({ ...field(name, text), kind: 'text' });
        break;
      }
      case 'user':
        if (!value.includes(':')) warn('The -u flag has no password, so an empty one was used.');
        headers.push(field('Authorization', basicAuth(value)));
        break;
      case 'oauth2-bearer':
        headers.push(field('Authorization', `Bearer ${value}`));
        break;
      case 'cookie':
        if (value.includes('=')) headers.push(field('Cookie', value));
        else if (value) warn(`Cookies in the file ${value} were not imported.`);
        break;
      case 'user-agent':
        headers.push(field('User-Agent', value));
        break;
      case 'referer':
        headers.push(field('Referer', value.replace(/;auto$/, '')));
        break;
      case 'range':
        headers.push(field('Range', `bytes=${value}`));
        break;
    }
  };

  const args = tokens.words.slice(1);
  /** Handles one flag. `attached` is a value glued to a short flag, as in -XPOST. Returns true if it took a value. */
  const handle = (flag: string, shown: string, attached: string | undefined): boolean => {
    const used = USED_WITH_VALUE.has(flag);
    const unsupported = UNSUPPORTED_WITH_VALUE.has(flag);
    if (used || unsupported || IGNORED_WITH_VALUE.has(flag)) {
      const value = attached ?? args.shift();
      if (value === undefined) throw new CurlError(`The command looks cut off: ${shown} has no value.`);
      if (used) apply(flag, value);
      if (unsupported) warn(`${shown} is not supported and was ignored.`);
      return true;
    }
    if (flag === 'get') get = true;
    else if (flag === 'head') head = true;
    else if (!IGNORED.has(flag)) warn(`${shown} is not supported and was ignored.`);
    return false;
  };

  while (args.length > 0) {
    const arg = args.shift()!;
    if (arg === '--next' || arg === '-:') {
      warn('Only the first request was imported. Everything after --next was ignored.');
      break;
    }
    if (arg.startsWith('--') && arg.length > 2) {
      handle(arg.slice(2), arg, undefined);
    } else if (arg.startsWith('-') && arg.length > 1 && arg !== '--') {
      for (let i = 1; i < arg.length; i++) {
        const letter = arg[i]!;
        if (handle(SHORT[letter] ?? letter, `-${letter}`, arg.slice(i + 1) || undefined)) break;
      }
    } else if (arg !== '--') {
      urls.push(arg);
    }
  }

  if (urls.length === 0) throw new CurlError('The command has no URL.');
  if (urls.length > 1) warn('The command has more than one URL. Only the first was imported.');

  const hasData = data.length > 0 || unreadableFile;
  const text = data.join(json ? '' : '&');
  if (get && text) query.push(text);

  const request = emptyRequest();
  const { url, auth } = cleanUrl(urls[0]!, query);
  request.url = url;
  if (auth && !isSet('authorization')) headers.push(field('Authorization', auth));
  request.method = method || (head ? 'HEAD' : !get && (hasData || form.length > 0) ? 'POST' : 'GET');

  if (json && !isSet('accept')) headers.push(field('Accept', 'application/json'));

  const contentTypeRow = headers.find((h) => sameName(h.name, 'content-type'));
  let dropContentType = false;
  if (form.length > 0) {
    request.body = { type: 'form-data', fields: form };
    dropContentType = true;
    if (hasData) warn('The command mixes -F and -d, which curl does not allow. Only the -F fields were imported.');
  } else if (hasData && !get) {
    const implied = removed.has('content-type') ? '' : json ? 'application/json' : 'application/x-www-form-urlencoded';
    const contentType = contentTypeRow?.value ?? implied;
    const { body, keepHeader } = importBody(text, contentType);
    request.body = body;
    if (contentTypeRow) dropContentType = !keepHeader;
    else if (keepHeader && contentType) headers.push(field('Content-Type', contentType));
    if (body.type === 'raw' && !contentTypeRow && implied && /^\s*[{[]/.test(text)) {
      warn('The body looks like JSON but the command has no JSON Content-Type, so curl sends it as form data.');
    }
  }

  const host = headers.find((h) => sameName(h.name, 'host'));
  if (host && !sameHost(host.value, request.url)) warn(`Browsers can't change the Host header, so ${host.value} is not sent.`);

  request.headers = dropContentType ? headers.filter((h) => h !== contentTypeRow) : headers;
  request.useBrowserCookies = !headers.some((h) => sameName(h.name, 'cookie'));
  return { request, warnings };
}

const shorten = (text: string) => (text.length > 60 ? `${text.slice(0, 60)}…` : text);

function splitOnce(text: string, separator: string): [string, string] {
  const at = text.indexOf(separator);
  return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at + 1)];
}

/** curl's forms: "content", "=content" and "name=content". Only the content is encoded. */
function urlencodeData(value: string): string {
  const [name, content] = splitOnce(value, '=');
  if (!value.includes('=')) return encodeURIComponent(value);
  return (name ? `${name}=` : '') + encodeURIComponent(content);
}

function basicAuth(credentials: string): string {
  const bytes = new TextEncoder().encode(credentials.includes(':') ? credentials : `${credentials}:`);
  return `Basic ${btoa(String.fromCharCode(...bytes))}`;
}

const safeDecode = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/** Adds the scheme curl assumes, moves credentials out of the URL, and appends query parts. */
function cleanUrl(input: string, query: string[]): { url: string; auth?: string } {
  let url = /^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : `http://${input}`;
  let auth: string | undefined;
  const credentials = /^([a-z][a-z0-9+.-]*:\/\/)([^/?#@]*)@/i.exec(url);
  if (credentials) {
    auth = basicAuth(safeDecode(credentials[2]!));
    url = credentials[1]! + url.slice(credentials[0].length);
  }
  url = url.replace(/#.*$/s, '');
  if (query.length > 0) url += (url.includes('?') ? '&' : '?') + query.join('&');
  return { url, ...(auth && { auth }) };
}

function sameHost(host: string, url: string): boolean {
  try {
    return new URL(url).host === host.toLowerCase();
  } catch {
    return false;
  }
}

/** name=value, name=@file and name=<file, each with optional ;type= and ;filename= parts. */
function parseFormField(input: string, warn: (text: string) => void): FormField {
  const [name, spec] = splitOnce(input, '=');
  const marker = spec[0] === '@' || spec[0] === '<' ? spec[0] : '';
  let rest = spec.slice(marker.length);
  let value: string;

  const quoted = /^"((?:[^"\\]|\\.)*)"/s.exec(rest);
  if (quoted) {
    value = quoted[1]!.replace(/\\(["\\])/g, '$1');
    rest = rest.slice(quoted[0].length);
  } else {
    const end = rest.search(/;\s*(type|filename|headers|encoder)=/i);
    value = end < 0 ? rest : rest.slice(0, end);
    rest = end < 0 ? '' : rest.slice(end);
  }
  const option = (key: string) => {
    const match = new RegExp(`;\\s*${key}=(?:"([^"]*)"|([^;]*(?:;\\s*charset=[^;]*)?))`, 'i').exec(rest);
    return match ? (match[1] ?? match[2])!.trim() : undefined;
  };
  const contentType = option('type');

  if (marker === '@') {
    const fileName = option('filename') ?? value.split('/').pop()!;
    return { ...field(name, ''), kind: 'file', fileName, contentType };
  }
  if (marker === '<') {
    warn(`The extension can't read ${value} from your disk. Paste its contents into the "${name}" row.`);
    value = '';
  }
  return { ...field(name, value), kind: 'text', contentType };
}
