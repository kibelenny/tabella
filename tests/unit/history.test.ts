import { expect, it } from 'vitest';
import { toStored } from '../../src/core/draft';
import { addEntry, type HistoryEntry } from '../../src/core/history';
import { emptyRequest, field } from '../../src/core/request';

const entry = (id: string, url = id): HistoryEntry => ({
  id, at: 0, request: { ...emptyRequest(), url }, outcome: { status: 200, durationMs: 1 },
});

it('moves a repeated request to the top', () => {
  const entries = [entry('1', 'a'), entry('2', 'b')];
  expect(addEntry(entries, entry('3', 'b')).map((e) => e.id)).toEqual(['3', '1']);
});

it('recognises a request whose keys come back from storage in another order', () => {
  const stored = entry('1', 'a');
  stored.request = Object.fromEntries(Object.entries(stored.request).reverse()) as typeof stored.request;
  expect(addEntry([stored], entry('2', 'a'))).toHaveLength(1);
});

it('keeps the latest 100', () => {
  const entries = Array.from({ length: 100 }, (_, i) => entry(String(i)));
  const next = addEntry(entries, entry('new'));
  expect(next).toHaveLength(100);
  expect(next[0]!.id).toBe('new');
});

it('stores the name of a file, not the file', () => {
  const fields = [{ ...field('doc', ''), kind: 'file' as const, file: new File(['x'], 'a.txt') }];
  const { body } = toStored({ ...emptyRequest(), body: { type: 'form-data', fields } });
  expect(body).toEqual({ type: 'form-data', fields: [{ name: 'doc', value: '', enabled: true, kind: 'file', fileName: 'a.txt' }] });
});
