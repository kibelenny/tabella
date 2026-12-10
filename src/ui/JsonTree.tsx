import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  copyText, isContainer, kindOf, MAX_MATCHES, parentId, pathOf, plainText, search, summary, visibleRows,
  type NodeId, type Row,
} from '../core/json';
import { CopyButton } from './CopyButton';

const ROW_HEIGHT = 22;
const OVERSCAN = 10;
const DEPTHS: [string, number][] = [['1', 1], ['2', 2], ['3', 3], ['All', Infinity]];

export function JsonTree({ data }: { data: unknown }) {
  const [depth, setDepth] = useState(2);
  /** Containers opened or closed by hand. These win over depth and search. */
  const [overrides, setOverrides] = useState<ReadonlyMap<NodeId, boolean>>(new Map());
  const [selected, setSelected] = useState<NodeId | null>(null);
  const [query, setQuery] = useState('');
  const [needle, setNeedle] = useState('');
  const [matchIndex, setMatchIndex] = useState(0);
  const [view, setView] = useState({ top: 0, height: 600 });
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (query === needle) return;
    const timer = setTimeout(() => {
      setNeedle(query);
      setMatchIndex(0);
      setOverrides(new Map());
    }, 150);
    return () => clearTimeout(timer);
  }, [query, needle]);

  const found = useMemo(() => search(data, needle), [data, needle]);
  const matches = useMemo(() => new Set(found.matches), [found]);
  const rows = useMemo(
    () => visibleRows(data, (id, level) => overrides.get(id) ?? (level < depth || found.ancestors.has(id))),
    [data, depth, overrides, found],
  );
  const currentMatch = found.matches[matchIndex];

  useEffect(() => {
    if (currentMatch === undefined) return;
    setSelected(currentMatch);
    // Reopen anything closed by hand that hides the match.
    setOverrides((current) => {
      const next = new Map(current);
      for (let id = currentMatch; id !== ''; ) next.delete((id = parentId(id)));
      return next;
    });
  }, [currentMatch, found]);

  // Runs after the detail bar has opened, since that can cover the row that was just selected.
  useLayoutEffect(() => {
    const element = scroller.current!;
    const index = selected === null ? -1 : rows.findIndex((row) => row.id === selected);
    if (index < 0) return;
    const top = index * ROW_HEIGHT;
    const below = top + ROW_HEIGHT - (element.scrollTop + element.clientHeight);
    if (below > 200 || top < element.scrollTop - 200) element.scrollTop = top - element.clientHeight / 2;
    else if (below > 0) element.scrollTop += below;
    else if (top < element.scrollTop) element.scrollTop = top;
  }, [selected]);

  useEffect(() => {
    const element = scroller.current!;
    const observer = new ResizeObserver(() => setView({ top: element.scrollTop, height: element.clientHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const toggle = (row: Row) => setOverrides(new Map(overrides).set(row.id, !row.open));
  const step = (by: number) =>
    found.matches.length > 0 && setMatchIndex((matchIndex + by + found.matches.length) % found.matches.length);
  const openTo = (level: number) => {
    setDepth(level);
    setOverrides(new Map());
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const index = rows.findIndex((row) => row.id === selected);
    const row = rows[index];
    const go = (id: NodeId | undefined) => id !== undefined && setSelected(id);
    if (e.key === 'ArrowDown') go(rows[Math.min(index + 1, rows.length - 1)]?.id);
    else if (e.key === 'ArrowUp') go(rows[Math.max(index - 1, 0)]?.id);
    else if (e.key === 'Home') go(rows[0]?.id);
    else if (e.key === 'End') go(rows.at(-1)?.id);
    else if (row && e.key === 'ArrowRight') {
      if (isContainer(row.value) && !row.open) toggle(row);
      else if (row.open && rows[index + 1]?.depth === row.depth + 1) go(rows[index + 1]!.id);
    } else if (row && e.key === 'ArrowLeft') {
      if (row.open) toggle(row);
      else go(parentId(row.id));
    } else if (row && (e.key === 'Enter' || e.key === ' ') && isContainer(row.value)) toggle(row);
    else return;
    e.preventDefault();
  };

  const first = Math.max(0, Math.floor(view.top / ROW_HEIGHT) - OVERSCAN);
  const shown = rows.slice(first, Math.ceil((view.top + view.height) / ROW_HEIGHT) + OVERSCAN);
  const selectedRow = useMemo(() => rows.find((row) => row.id === selected), [rows, selected]);

  return (
    <div class="tree-view">
      <div class="bar">
        <div class="depth" role="group" aria-label="Open to depth">
          <span>Depth</span>
          {DEPTHS.map(([text, level]) => (
            <button key={text} type="button" aria-pressed={depth === level} onClick={() => openTo(level)}>
              {text}
            </button>
          ))}
        </div>
        <div class="search">
          <input
            type="search"
            aria-label="Search the response"
            placeholder="Search"
            spellcheck={false}
            value={query}
            onInput={(e) => setQuery(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) step(e.shiftKey ? -1 : 1);
            }}
          />
          {needle && (
            <>
              <span class="matches" role="status">
                {found.matches.length === 0
                  ? 'No matches'
                  : `${matchIndex + 1} of ${found.matches.length.toLocaleString('en')}${found.matches.length >= MAX_MATCHES ? '+' : ''}`}
              </span>
              <button type="button" class="quiet" aria-label="Previous match" onClick={() => step(-1)}>↑</button>
              <button type="button" class="quiet" aria-label="Next match" onClick={() => step(1)}>↓</button>
            </>
          )}
        </div>
      </div>

      <div
        ref={scroller}
        class="tree code"
        role="tree"
        aria-label="Response JSON"
        tabIndex={0}
        aria-activedescendant={selectedRow ? `node${selectedRow.id}` : undefined}
        onKeyDown={onKeyDown}
        onScroll={(e) => setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight })}
      >
        <div style={{ height: `${rows.length * ROW_HEIGHT}px` }}>
          <div style={{ transform: `translateY(${first * ROW_HEIGHT}px)` }}>
            {shown.map((row) => (
              <TreeRow
                key={row.id}
                row={row}
                selected={row.id === selected}
                match={matches.has(row.id)}
                onClick={() => {
                  setSelected(row.id);
                  if (isContainer(row.value)) toggle(row);
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {selectedRow && (
        <div class="detail">
          <div class="bar">
            <code class="path">{pathOf(data, selectedRow.id) || 'Whole response'}</code>
            {selectedRow.id !== '' && <CopyButton label="Copy path" text={() => pathOf(data, selectedRow.id)} />}
            <CopyButton label="Copy value" text={() => copyText(selectedRow.value)} />
          </div>
          {!isContainer(selectedRow.value) && <pre class="code">{plainText(selectedRow.value)}</pre>}
        </div>
      )}
    </div>
  );
}

type TreeRowProps = { row: Row; selected: boolean; match: boolean; onClick: () => void };

function TreeRow({ row, selected, match, onClick }: TreeRowProps) {
  const container = isContainer(row.value);
  const kind = kindOf(row.value);
  // Long strings are cut here and shown in full below the tree.
  const text = container ? '' : JSON.stringify(typeof row.value === 'string' ? row.value.slice(0, 500) : row.value);
  return (
    <div
      id={`node${row.id}`}
      role="treeitem"
      aria-level={row.depth + 1}
      aria-selected={selected}
      aria-expanded={container ? row.open : undefined}
      class={`row ${selected ? 'selected' : ''} ${match ? 'match' : ''}`}
      style={{ '--depth': row.depth }}
      onClick={onClick}
    >
      <span class={`twist ${container ? (row.open ? 'open' : 'closed') : ''}`} aria-hidden="true" />
      {row.key !== null && <span class={typeof row.key === 'number' ? 'index' : 'key'}>{row.key}</span>}
      {row.key !== null && <span class="colon">: </span>}
      {container ? (
        <span class="summary">{row.open ? (kind === 'array' ? '[' : '{') : summary(row.value as object)}</span>
      ) : (
        <span class={`value ${kind}`}>{text}</span>
      )}
    </div>
  );
}
