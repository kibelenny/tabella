/** Numbers whose digits JSON.parse would change are kept as this, a built-in that JSON.stringify writes out as is. */
type RawJson = { rawJSON: string };
const native = JSON as unknown as { rawJSON(text: string): RawJson; isRawJSON(value: unknown): value is RawJson };

export function parseJson(text: string): unknown {
  const reviver = (_key: string, value: unknown, context?: { source?: string }) =>
    typeof value === 'number' && context?.source && context.source !== String(value)
      ? native.rawJSON(context.source)
      : value;
  return JSON.parse(text, reviver as (key: string, value: unknown) => unknown);
}

export const formatJson = (text: string) => JSON.stringify(parseJson(text), null, 2);

export type Kind = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';

export function kindOf(value: unknown): Kind {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (native.isRawJSON(value)) return 'number';
  return typeof value as Kind;
}

export const isContainer = (value: unknown): value is object => {
  const kind = kindOf(value);
  return kind === 'object' || kind === 'array';
};

export function summary(value: object): string {
  const count = Array.isArray(value) ? value.length : Object.keys(value).length;
  return Array.isArray(value)
    ? `[…] ${count.toLocaleString('en')} ${count === 1 ? 'item' : 'items'}`
    : `{…} ${count.toLocaleString('en')} ${count === 1 ? 'key' : 'keys'}`;
}

/** What "Copy value" puts on the clipboard: plain text for strings, JSON for everything else. */
export const copyText = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value, null, 2));

/** Identifies a node by its keys, as in /items/3/name. The root is the empty string. */
export type NodeId = string;

const childId = (parent: NodeId, key: string | number): NodeId =>
  `${parent}/${typeof key === 'number' ? key : key.replaceAll('~', '~0').replaceAll('/', '~1')}`;

const children = (value: object): [string | number, unknown][] =>
  Array.isArray(value) ? value.map((item, index) => [index, item]) : Object.entries(value);

export type Row = { id: NodeId; depth: number; key: string | number | null; value: unknown; open: boolean };

/** Lists the rows that are visible, given which containers are open. */
export function visibleRows(root: unknown, isOpen: (id: NodeId, depth: number) => boolean): Row[] {
  const rows: Row[] = [];
  const visit = (id: NodeId, depth: number, key: string | number | null, value: unknown) => {
    const container = isContainer(value);
    const open = container && isOpen(id, depth);
    rows.push({ id, depth, key, value, open });
    if (open) for (const [childKey, child] of children(value)) visit(childId(id, childKey), depth + 1, childKey, child);
  };
  visit('', 0, null, root);
  return rows;
}

export const MAX_MATCHES = 10_000;

/** Finds keys and plain values containing the text, and every container that has to be open to show them. */
export function search(root: unknown, text: string): { matches: NodeId[]; ancestors: Set<NodeId> } {
  const matches: NodeId[] = [];
  const ancestors = new Set<NodeId>();
  const needle = text.toLowerCase();
  if (!needle) return { matches, ancestors };

  const trail: NodeId[] = [];
  const visit = (id: NodeId, key: string | number | null, value: unknown) => {
    if (matches.length >= MAX_MATCHES) return;
    const container = isContainer(value);
    const inKey = typeof key === 'string' && key.toLowerCase().includes(needle);
    if (inKey || (!container && plainText(value).toLowerCase().includes(needle))) {
      matches.push(id);
      for (const ancestor of trail) ancestors.add(ancestor);
    }
    if (container) {
      trail.push(id);
      for (const [childKey, child] of children(value)) visit(childId(id, childKey), childKey, child);
      trail.pop();
    }
  };
  visit('', null, root);
  return { matches, ancestors };
}

export const plainText = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));

/** Turns a node id into the path you would write in JavaScript: data.items[3].id */
export function pathOf(root: unknown, id: NodeId): string {
  let path = '';
  let current = root;
  for (const part of id.split('/').slice(1)) {
    const key = part.replaceAll('~1', '/').replaceAll('~0', '~');
    if (Array.isArray(current)) path += `[${key}]`;
    else if (/^[\p{L}_$][\p{L}\p{N}_$]*$/u.test(key)) path += path ? `.${key}` : key;
    else path += `[${JSON.stringify(key)}]`;
    current = (current as Record<string, unknown>)[key];
  }
  return path;
}

export const parentId = (id: NodeId): NodeId => id.slice(0, Math.max(0, id.lastIndexOf('/')));
