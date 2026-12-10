import { field, type Body, type FormField } from './request';

/** Content types the editor adds by itself, so an imported header row for them would be redundant. */
const IMPLIED: Partial<Record<Body['type'], string>> = {
  json: 'application/json',
  urlencoded: 'application/x-www-form-urlencoded',
};

/** Picks the body editor that fits a captured body. `keepHeader` is false if the editor sets the same Content-Type. */
export function importBody(text: string, contentType: string): { body: Body; keepHeader: boolean } {
  const body = pickBody(text, contentType);
  const implied = IMPLIED[body.type];
  return { body, keepHeader: body.type !== 'form-data' && contentType.trim().toLowerCase() !== implied };
}

function pickBody(text: string, contentType: string): Body {
  if (/^[^;]*[/+]json\s*(;|$)/i.test(contentType)) return { type: 'json', text };
  if (/^application\/x-www-form-urlencoded/i.test(contentType) && isPairs(text)) {
    return { type: 'urlencoded', fields: [...new URLSearchParams(text)].map(([name, value]) => field(name, value)) };
  }
  if (/^multipart\/form-data/i.test(contentType)) {
    const fields = parseMultipart(text, contentType);
    if (fields) return { type: 'form-data', fields };
  }
  return { type: 'raw', text };
}

/** True for a=1&b=2, false for JSON, XML or text that merely contains "=". */
const isPairs = (text: string) =>
  text !== '' && !/^\s*[{["<]/.test(text) && !/[\r\n]/.test(text) && text.split('&').every((pair) => /^[^=]+=/.test(pair));

export function parseMultipart(text: string, contentType: string): FormField[] | null {
  const boundary = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  if (!boundary) return null;
  const pieces = `\r\n${text.replace(/\r?\n/g, '\r\n')}`.split(`\r\n--${boundary[1] ?? boundary[2]}`);
  const fields: FormField[] = [];
  for (const piece of pieces.slice(1)) {
    if (piece.startsWith('--')) break;
    const split = piece.indexOf('\r\n\r\n');
    if (split < 0) return null;
    const head = piece.slice(0, split);
    const name = attribute(head, 'name');
    if (name === undefined) return null;
    const fileName = attribute(head, 'filename');
    const type = /^content-type:\s*(.+)$/im.exec(head)?.[1]?.trim();
    fields.push(
      fileName === undefined
        ? { ...field(name, piece.slice(split + 4)), kind: 'text' }
        : { ...field(name, ''), kind: 'file', fileName, contentType: type },
    );
  }
  return fields.length > 0 ? fields : null;
}

function attribute(head: string, name: string): string | undefined {
  const match = new RegExp(`^content-disposition:.*;\\s*${name}="([^"]*)"`, 'im').exec(head);
  return match?.[1]!.replace(/%22/g, '"').replace(/%0D/gi, '\r').replace(/%0A/gi, '\n');
}
