import { normalizeUrl } from '../build';
import { activeFields, sameName, type ApiRequest } from '../request';

const quote = (text: string) => (/^[\w@%+=:,./-]+$/.test(text) ? text : `'${text.replaceAll("'", `'\\''`)}'`);

/** Browser cookies are never included, so sharing the command doesn't share a session. */
export function toCurl(request: ApiRequest): string {
  const { body } = request;
  let url = request.url.trim();
  try {
    url = normalizeUrl(url);
  } catch {
    // Export what was typed. The command is still a useful starting point.
  }

  const parts: string[] = [];
  const hasBody =
    (body.type === 'json' || body.type === 'raw' ? body.text !== '' : body.type !== 'none');
  const method = request.method.toUpperCase();
  if (method === 'HEAD' && !hasBody) parts.push('-I');
  else if (method !== (hasBody ? 'POST' : 'GET')) parts.push(`-X ${quote(method)}`);
  // Stops curl from treating brackets in the URL as a pattern.
  if (/[[\]{}]/.test(url)) parts.push('-g');

  const headers = activeFields(request.headers).filter(
    ({ name }) =>
      !(sameName(name, 'cookie') && request.useBrowserCookies) &&
      !(sameName(name, 'content-type') && body.type === 'form-data'),
  );
  for (const { name, value } of headers) {
    parts.push(`-H ${quote(value.trim() ? `${name.trim()}: ${value.trim()}` : `${name.trim()};`)}`);
  }

  const hasContentType = headers.some((h) => sameName(h.name, 'content-type'));
  if (hasBody) {
    switch (body.type) {
      case 'json':
        if (!hasContentType) parts.push(`-H 'Content-Type: application/json'`);
        parts.push(`--data-raw ${quote(body.text)}`);
        break;
      case 'raw':
        // Otherwise curl adds a form Content-Type of its own.
        if (!hasContentType) parts.push(`-H 'Content-Type:'`);
        parts.push(`--data-raw ${quote(body.text)}`);
        break;
      case 'urlencoded': {
        const pairs = new URLSearchParams(activeFields(body.fields).map((f) => [f.name, f.value]));
        parts.push(`--data-raw ${quote(pairs.toString())}`);
        break;
      }
      case 'form-data':
        for (const row of activeFields(body.fields)) {
          const type = row.contentType ? `;type=${row.contentType}` : '';
          if (row.kind === 'file') {
            parts.push(`-F ${quote(`${row.name}=@${row.file?.name ?? row.fileName ?? 'file'}${type}`)}`);
          } else if (type) {
            parts.push(`-F ${quote(`${row.name}="${row.value.replace(/(["\\])/g, '\\$1')}"${type}`)}`);
          } else {
            parts.push(`--form-string ${quote(`${row.name}=${row.value}`)}`);
          }
        }
        break;
    }
  }
  return [`curl ${quote(url)}`, ...parts].join(' \\\n  ');
}
