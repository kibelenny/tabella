import { useEffect, useMemo, useState } from 'preact/hooks';
import { parseJson } from '../core/json';
import type { ApiResponse } from '../core/send';
import { CopyButton } from './CopyButton';
import { JsonTree } from './JsonTree';
import { Tabs } from './Tabs';

type View = 'tree' | 'pretty' | 'raw' | 'headers';

/** Drawing more text than this at once makes the page sluggish. */
const TEXT_LIMIT = 300_000;

export function formatSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export const formatDuration = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`);

export const statusClass = (status: number) => (status < 300 ? 'ok' : status < 400 ? 'redirect' : 'bad');

async function decode(response: ApiResponse): Promise<string | null> {
  const bytes = new Uint8Array(await response.body.arrayBuffer());
  if (bytes.subarray(0, 2000).includes(0)) return null;
  const charset = /charset="?([^";\s]+)/i.exec(response.contentType)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

function tryJson(text: string | null): { data: unknown } | null {
  if (!text?.trim()) return null;
  try {
    return { data: parseJson(text) };
  } catch {
    return null;
  }
}

export function ResponseView({ response }: { response: ApiResponse }) {
  /** undefined while decoding, null for binary data. */
  const [text, setText] = useState<string | null>();
  const [chosen, setChosen] = useState<View>('tree');
  useEffect(() => {
    let current = true;
    void decode(response).then((result) => current && setText(result));
    return () => {
      current = false;
    };
  }, [response]);

  const json = useMemo(() => tryJson(text ?? null), [text]);
  const pretty = useMemo(() => (json && chosen === 'pretty' ? JSON.stringify(json.data, null, 2) : ''), [json, chosen]);
  const view: View = !json && (chosen === 'tree' || chosen === 'pretty') ? 'raw' : chosen;

  return (
    <section class="response" aria-label="Response">
      <div class="status-line" role="status">
        <strong class={statusClass(response.status)}>
          {response.status} {response.statusText}
        </strong>
        <span>{formatDuration(response.durationMs)}</span>
        <span>{formatSize(response.body.size)}</span>
      </div>
      {response.finalUrl && <p class="note">Redirected to {response.finalUrl}</p>}
      {response.notes.map((note) => (
        <p key={note} class="note">{note}</p>
      ))}
      {text !== undefined && (
        <>
          <div class="bar tab-bar">
            <Tabs<View>
              label="Response view"
              current={view}
              onSelect={setChosen}
              tabs={[
                ...(json ? ([{ id: 'tree', text: 'Tree' }, { id: 'pretty', text: 'Pretty' }] as const) : []),
                { id: 'raw', text: 'Raw' },
                { id: 'headers', text: 'Headers', count: response.headers.length },
              ]}
            />
            {text && view !== 'headers' && <CopyButton label="Copy" text={() => (view === 'raw' ? text : JSON.stringify(json!.data, null, 2))} />}
          </div>
          {view === 'tree' && json && <JsonTree data={json.data} />}
          {view === 'pretty' && <LongText text={pretty} />}
          {view === 'raw' &&
            (text === null ? <Binary response={response} /> : text ? <LongText text={text} /> : <p class="empty">The response has no body.</p>)}
          {view === 'headers' && (
            <div class="scroll">
              <dl class="headers code">
                {response.headers.map(([name, value], index) => (
                  <div key={index}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <p class="note">Browsers hide Set-Cookie, so it is never listed here.</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function LongText({ text }: { text: string }) {
  const [all, setAll] = useState(false);
  const cut = !all && text.length > TEXT_LIMIT;
  return (
    <div class="scroll">
      <pre class="code">{cut ? text.slice(0, TEXT_LIMIT) : text}</pre>
      {cut && (
        <p class="note">
          Showing the first {formatSize(TEXT_LIMIT)} of text.{' '}
          <button type="button" class="link" onClick={() => setAll(true)}>Show all</button>
        </p>
      )}
    </div>
  );
}

function Binary({ response }: { response: ApiResponse }) {
  const save = () => {
    const url = URL.createObjectURL(response.body);
    const link = Object.assign(document.createElement('a'), { href: url, download: 'response' });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  return (
    <div class="empty">
      <p>
        This is a file, not text ({response.contentType || 'unknown type'}, {formatSize(response.body.size)}).
      </p>
      <button type="button" onClick={save}>Save file</button>
    </div>
  );
}
