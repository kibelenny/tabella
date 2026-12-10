import type { Body, BodyType, FormField } from './request';

/** What each body type last held, so switching away and back loses nothing. */
export type BodyStash = Partial<Record<BodyType, Body>>;

/** Changes the body type, carrying text to text and rows to rows when the new type is still empty. */
export function switchBody(body: Body, type: BodyType, stash: BodyStash): Body {
  if (body.type === type) return body;
  stash[body.type] = body;
  const saved = stash[type];
  if (saved && !isEmpty(saved)) return saved;

  switch (type) {
    case 'none':
      return { type };
    case 'json':
    case 'raw':
      return { type, text: 'text' in body ? body.text : '' };
    case 'urlencoded':
      return { type, fields: body.type === 'form-data' ? body.fields.filter((f) => f.kind === 'text').map(({ name, value, enabled }) => ({ name, value, enabled })) : [] };
    case 'form-data':
      return { type, fields: body.type === 'urlencoded' ? body.fields.map((f): FormField => ({ ...f, kind: 'text' })) : [] };
  }
}

const isEmpty = (body: Body) =>
  body.type === 'none' || ('text' in body ? body.text === '' : body.fields.length === 0);
