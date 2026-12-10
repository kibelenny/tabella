import { describe, expect, it } from 'vitest';
import { copyText, formatJson, parseJson, pathOf, search, summary, visibleRows } from '../../src/core/json';

const data = { total: 2, items: [{ id: 1, 'full-name': 'Ann' }, { id: 2, tags: [] }], 'a/b~c': { '3': null } };
const ids = (depth: number) => visibleRows(data, (_, level) => level < depth).map((row) => row.id);

describe('numbers', () => {
  it('keeps digits that JSON.parse would lose', () => {
    expect(formatJson('{"id":9007199254740993,"price":1.10,"n":5}')).toBe(
      '{\n  "id": 9007199254740993,\n  "price": 1.10,\n  "n": 5\n}',
    );
    const id = (parseJson('{"id":9007199254740993}') as { id: unknown }).id;
    expect(copyText(id)).toBe('9007199254740993');
    expect(visibleRows({ id }, () => true)).toHaveLength(2);
  });
});

describe('visibleRows', () => {
  it('opens to a depth', () => {
    expect(ids(0)).toEqual(['']);
    expect(ids(1)).toEqual(['', '/total', '/items', '/a~1b~0c']);
    expect(ids(2)).toEqual(['', '/total', '/items', '/items/0', '/items/1', '/a~1b~0c', '/a~1b~0c/3']);
  });

  it('handles a plain value at the top', () => expect(visibleRows('hi', () => true)).toHaveLength(1));
});

describe('pathOf', () => {
  it.each([
    ['', ''],
    ['/items/0/id', 'items[0].id'],
    ['/items/0/full-name', 'items[0]["full-name"]'],
    ['/a~1b~0c/3', '["a/b~c"]["3"]'],
  ])('%j is %j', (id, path) => expect(pathOf(data, id)).toBe(path));

  it('starts with an index for a top-level array', () => expect(pathOf([{ a: 1 }], '/0/a')).toBe('[0].a'));
});

describe('search', () => {
  it('matches keys and values, and opens what hides them', () => {
    expect(search(data, 'ANN')).toEqual({ matches: ['/items/0/full-name'], ancestors: new Set(['', '/items', '/items/0']) });
    expect(search(data, 'id').matches).toEqual(['/items/0/id', '/items/1/id']);
    expect(search(data, 'null').matches).toEqual(['/a~1b~0c/3']);
    expect(search(data, '').matches).toEqual([]);
  });
});

it('summarises closed nodes', () => {
  expect(summary([1])).toBe('[…] 1 item');
  expect(summary({ a: 1, b: 2 })).toBe('{…} 2 keys');
  expect(summary([])).toBe('[…] 0 items');
});
