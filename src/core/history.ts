import { toStored } from './draft';
import type { ApiRequest } from './request';

export type Outcome = { status: number; durationMs: number } | { failure: string };
export type HistoryEntry = { id: string; at: number; request: ApiRequest; outcome: Outcome };

const LIMIT = 100;

/** Identical requests give identical text. Keys are sorted because Chrome's storage doesn't keep their order. */
const fingerprint = (request: ApiRequest) =>
  JSON.stringify(request, (_key, value: unknown) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  );

/** Puts an entry first, replacing an earlier one for the same request. */
export function addEntry(entries: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const key = fingerprint(entry.request);
  return [entry, ...entries.filter((other) => fingerprint(other.request) !== key)].slice(0, LIMIT);
}

export async function loadHistory(): Promise<HistoryEntry[]> {
  const { history } = await chrome.storage.local.get('history');
  return (history as HistoryEntry[] | undefined) ?? [];
}

/** The lock keeps two open windows from overwriting each other's entries. */
const update = (change: (entries: HistoryEntry[]) => HistoryEntry[]) =>
  navigator.locks.request('history', async () => {
    await chrome.storage.local.set({ history: change(await loadHistory()) });
  });

export const recordSend = (request: ApiRequest, outcome: Outcome) =>
  update((entries) => addEntry(entries, { id: crypto.randomUUID(), at: Date.now(), request: toStored(request), outcome }));

export const removeEntry = (id: string) => update((entries) => entries.filter((entry) => entry.id !== id));

export const clearHistory = () => update(() => []);
