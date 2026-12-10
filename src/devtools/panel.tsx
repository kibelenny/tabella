import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { handOff } from '../core/handoff';
import { fromHar, isApiCall, type HarEntry } from '../core/har';
import { formatDuration, statusClass } from '../ui/ResponseView';
import '../ui/styles.css';

const LIMIT = 500;

const keyOf = (entry: HarEntry) => `${new Date(entry.startedDateTime).getTime()} ${entry.request.method} ${entry.request.url}`;

function Panel() {
  const [entries, setEntries] = useState<HarEntry[]>([]);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const add = (found: HarEntry[]) =>
      setEntries((current) => {
        const known = new Set(current.map(keyOf));
        return [...current, ...found.filter((entry) => isApiCall(entry) && !known.has(keyOf(entry)))].slice(-LIMIT);
      });
    const onFinished = (entry: unknown) => add([entry as HarEntry]);
    chrome.devtools.network.onRequestFinished.addListener(onFinished);
    chrome.devtools.network.getHAR((log) => add((log as unknown as { entries: HarEntry[] }).entries));
    return () => chrome.devtools.network.onRequestFinished.removeListener(onFinished);
  }, []);

  const use = (entry: HarEntry) => {
    const { request, warnings } = fromHar(entry);
    setError('');
    handOff(request, warnings, chrome.devtools.inspectedWindow.tabId).catch((e: Error) => setError(e.message));
  };

  const needle = filter.trim().toLowerCase();
  const shown = entries.filter(({ request }) => `${request.method} ${request.url}`.toLowerCase().includes(needle));
  return (
    <div class="app list-page">
      <div class="bar list-bar">
        <input type="search" aria-label="Filter calls" placeholder="Filter" value={filter} onInput={(e) => setFilter(e.currentTarget.value)} />
        <button type="button" class="quiet" disabled={entries.length === 0} onClick={() => setEntries([])}>Clear list</button>
      </div>
      {error && <p class="note error">Couldn't open the request. {error}</p>}
      {entries.length === 0 ? (
        <p class="empty">Use the page, and its API calls will be listed here. Reload it to catch the calls it makes on startup.</p>
      ) : shown.length === 0 ? (
        <p class="empty">No call matches "{filter}".</p>
      ) : (
        <ul class="list">
          {shown.toReversed().map((entry) => (
            <li key={keyOf(entry)}>
              <div class="pick" title={entry.request.url}>
                <span class="method">{entry.request.method}</span>
                <span class="code url">{entry.request.url.replace(/^https?:\/\//, '')}</span>
                <span class="meta">
                  {entry.response.status ? (
                    <span class={statusClass(entry.response.status)}>{entry.response.status}</span>
                  ) : (
                    <span class="bad">Failed</span>
                  )}
                  <span>{formatDuration(entry.time)}</span>
                </span>
              </div>
              <button type="button" aria-label={`Use ${entry.request.method} ${entry.request.url}`} onClick={() => use(entry)}>
                Use
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

render(<Panel />, document.getElementById('app')!);
