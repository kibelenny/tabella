import { useEffect, useState } from 'preact/hooks';
import { clearHistory, loadHistory, removeEntry, type HistoryEntry } from '../core/history';
import { formatDuration, statusClass } from './ResponseView';

function when(at: number): string {
  const date = new Date(at);
  const isToday = date.toDateString() === new Date().toDateString();
  return date.toLocaleString([], { ...(!isToday && { day: 'numeric', month: 'short' }), hour: '2-digit', minute: '2-digit' });
}

export function HistoryList({ onPick }: { onPick: (entry: HistoryEntry) => void }) {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [filter, setFilter] = useState('');
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const load = () => void loadHistory().then(setEntries);
    const onChanged = (changes: Record<string, unknown>) => 'history' in changes && load();
    load();
    chrome.storage.local.onChanged.addListener(onChanged);
    return () => chrome.storage.local.onChanged.removeListener(onChanged);
  }, []);

  if (!entries) return null;
  if (entries.length === 0) return <p class="empty">Nothing here yet. Every request you send is listed here.</p>;

  const needle = filter.trim().toLowerCase();
  const shown = entries.filter(({ request }) => `${request.method} ${request.url}`.toLowerCase().includes(needle));
  return (
    <>
      <div class="bar list-bar">
        <input type="search" aria-label="Filter history" placeholder="Filter" value={filter} onInput={(e) => setFilter(e.currentTarget.value)} />
        {confirming ? (
          <>
            <button type="button" onClick={() => void clearHistory()}>Delete all {entries.length}</button>
            <button type="button" class="quiet" onClick={() => setConfirming(false)}>Keep</button>
          </>
        ) : (
          <button type="button" class="quiet" onClick={() => setConfirming(true)}>Clear history</button>
        )}
      </div>
      <ul class="list">
        {shown.map((entry) => (
          <li key={entry.id}>
            <button type="button" class="pick" title={entry.request.url} onClick={() => onPick(entry)}>
              <span class="method">{entry.request.method}</span>
              <span class="code url">{entry.request.url.replace(/^https?:\/\//, '')}</span>
              <span class="meta">
                {'status' in entry.outcome ? (
                  <>
                    <span class={statusClass(entry.outcome.status)}>{entry.outcome.status}</span>
                    <span>{formatDuration(entry.outcome.durationMs)}</span>
                  </>
                ) : (
                  <span class="bad">{entry.outcome.failure}</span>
                )}
                <span>{when(entry.at)}</span>
              </span>
            </button>
            <button type="button" class="remove" aria-label={`Delete ${entry.request.method} ${entry.request.url}`} title="Delete" onClick={() => void removeEntry(entry.id)}>
              ×
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p class="empty">No request matches "{filter}".</p>}
    </>
  );
}
