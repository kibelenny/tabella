import { importBody } from './body-import';
import { importedHeader } from './managed-headers';
import { emptyRequest, field, sameName, type ApiRequest, type FormField } from './request';

/** The parts of a DevTools (HAR) record that we use. */
export type HarEntry = {
  startedDateTime: string | Date;
  time: number;
  _resourceType?: string;
  request: {
    method: string;
    url: string;
    headers: { name: string; value: string }[];
    postData?: {
      mimeType?: string;
      text?: string;
      params?: { name: string; value?: string; fileName?: string; contentType?: string }[];
    };
  };
  response: { status: number };
};

export const isApiCall = ({ _resourceType: type, request }: HarEntry) =>
  (type === 'fetch' || type === 'xhr') && /^https?:/.test(request.url) && request.method !== 'OPTIONS';

export function fromHar({ request: har }: HarEntry): { request: ApiRequest; warnings: string[] } {
  const request = emptyRequest();
  const warnings: string[] = [];
  request.method = har.method.toUpperCase();
  request.url = har.url.replace(/#.*$/, '');

  // The captured cookie may be out of date by the time this is sent, so the browser's current ones are used.
  const headers = har.headers.filter(({ name }) => !name.startsWith(':') && !sameName(name, 'cookie'));
  const contentType = headers.find((h) => sameName(h.name, 'content-type'))?.value ?? har.postData?.mimeType ?? '';
  let keepContentType = true;

  const { text, params } = har.postData ?? {};
  if (text) {
    const imported = importBody(text, contentType);
    request.body = imported.body;
    keepContentType = imported.keepHeader;
  } else if (params?.length) {
    const isForm = /^multipart\//i.test(contentType);
    request.body = isForm
      ? {
          type: 'form-data',
          // Chrome doesn't fill in fileName. It gives files the value "(binary)" instead.
          fields: params.map(({ name, value = '', fileName, contentType: type }): FormField =>
            fileName !== undefined || value === '(binary)'
              ? { ...field(name, ''), kind: 'file', fileName, contentType: type }
              : { ...field(name, value), kind: 'text' },
          ),
        }
      : {
          type: 'urlencoded',
          // Chrome leaves these encoded.
          fields: [...new URLSearchParams(params.map(({ name, value = '' }) => `${name}=${value}`).join('&'))].map(
            ([name, value]) => field(name, value),
          ),
        };
    keepContentType = false;
  } else if (Number(headers.find((h) => sameName(h.name, 'content-length'))?.value ?? 0) > 0) {
    warnings.push("DevTools didn't provide the body of this request. Add it yourself.");
  }

  request.headers = headers
    .filter(({ name }) => keepContentType || !sameName(name, 'content-type'))
    .map(({ name, value }) => importedHeader(name, value));
  return { request, warnings };
}
