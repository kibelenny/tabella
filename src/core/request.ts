export type Field = { name: string; value: string; enabled: boolean };

export type FormField = Field & {
  kind: 'text' | 'file';
  /** Only held in memory. Files can't be saved to storage, so a reloaded row has a fileName but no file. */
  file?: File | undefined;
  fileName?: string | undefined;
  contentType?: string | undefined;
};

export type Body =
  | { type: 'none' }
  | { type: 'json'; text: string }
  | { type: 'raw'; text: string }
  | { type: 'urlencoded'; fields: Field[] }
  | { type: 'form-data'; fields: FormField[] };

export type BodyType = Body['type'];

export type ApiRequest = {
  method: string;
  url: string;
  headers: Field[];
  useBrowserCookies: boolean;
  body: Body;
};

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

export function emptyRequest(): ApiRequest {
  return { method: 'GET', url: '', headers: [], useBrowserCookies: true, body: { type: 'none' } };
}

/** True if there is nothing in the request that clearing it would lose. */
export const isBlank = ({ method, url, headers, useBrowserCookies, body }: ApiRequest) =>
  method === 'GET' && url === '' && headers.length === 0 && useBrowserCookies && body.type === 'none';

export const field = (name: string, value: string, enabled = true): Field => ({ name, value, enabled });

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const activeFields = <T extends Field>(fields: T[]) => fields.filter((f) => f.enabled && f.name.trim() !== '');
