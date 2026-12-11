import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { requestAccess } from '../core/access';
import { buildRequest } from '../core/build';
import { toCurl } from '../core/curl/export';
import { looksLikeCurl, parseCurl } from '../core/curl/parse';
import { saveDraft } from '../core/draft';
import { onHandoff } from '../core/handoff';
import { recordSend, type Outcome } from '../core/history';
import { activeFields, emptyRequest, isBlank, METHODS, type ApiRequest } from '../core/request';
import { NetworkError, send, type ApiResponse } from '../core/send';
import { BodyPane } from './BodyPane';
import { CookiePane } from './CookiePane';
import { CopyButton } from './CopyButton';
import { FieldTable } from './FieldTable';
import { HistoryList } from './HistoryList';
import { ResponseView } from './ResponseView';
import { Tabs } from './Tabs';

type Pane = 'headers' | 'cookies' | 'body';
type Result =
  | { type: 'none' }
  | { type: 'sending' }
  | { type: 'response'; response: ApiResponse; id: number }
  | { type: 'problem'; text: string }
  | { type: 'no-response'; url: string };
type Notice = { text: string; warnings: string[]; previous?: ApiRequest };

const COMMON_HEADERS = ['Accept', 'Accept-Language', 'Authorization', 'Cache-Control', 'Content-Type', 'Cookie', 'If-None-Match', 'Origin', 'Referer', 'User-Agent', 'X-API-Key', 'X-CSRF-Token', 'X-Requested-With'];

let resultId = 0;

export function App({ initial }: { initial: ApiRequest }) {
  const [request, setRequest] = useState(initial);
  const [pane, setPane] = useState<Pane>(initial.body.type === 'none' ? 'headers' : 'body');
  const [result, setResult] = useState<Result>({ type: 'none' });
  const [notice, setNotice] = useState<Notice | null>(null);
  /** Changes when a different request is loaded, so panes don't keep state from the last one. */
  const [loadCount, setLoadCount] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const running = useRef<AbortController | null>(null);
  const urlInput = useRef<HTMLInputElement>(null);

  // A loaded URL should show its start, not wherever the cursor was left.
  useLayoutEffect(() => {
    const input = urlInput.current;
    if (!input || loadCount === 0) return;
    input.setSelectionRange(0, 0);
    input.scrollLeft = 0;
  }, [loadCount]);

  const change = (part: Partial<ApiRequest>) => setRequest((current) => ({ ...current, ...part }));

  useEffect(() => {
    const timer = setTimeout(() => void saveDraft(request), 200);
    return () => clearTimeout(timer);
  }, [request]);

  const load = (next: ApiRequest, newNotice: Notice | null) => {
    running.current?.abort();
    running.current = null;
    setRequest(next);
    setPane(next.body.type === 'none' ? 'headers' : 'body');
    setResult({ type: 'none' });
    setNotice(newNotice);
    setShowHistory(false);
    setLoadCount((count) => count + 1);
  };

  /** Replaces the request, and offers to undo that if there was something to lose. */
  const replace = (next: ApiRequest, text: string, warnings: string[] = []) =>
    load(next, { text, warnings, ...(!isBlank(request) && { previous: request }) });

  const clear = () => {
    replace(emptyRequest(), 'Cleared the request.');
    urlInput.current?.focus();
  };

  const latestReplace = useRef(replace);
  latestReplace.current = replace;
  useEffect(
    () => onHandoff(({ request: next, warnings }) => latestReplace.current(next, 'Loaded from DevTools.', warnings)),
    [],
  );

  const onPaste = (e: ClipboardEvent) => {
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (!looksLikeCurl(text)) return;
    e.preventDefault();
    try {
      const { request: next, warnings } = parseCurl(text);
      replace(next, 'Imported the curl command.', warnings);
    } catch (error) {
      setNotice({ text: `Couldn't import the curl command. ${(error as Error).message}`, warnings: [] });
    }
  };

  const run = async () => {
    if (running.current) return;
    const controller = new AbortController();
    running.current = controller;
    // After loading another request, this one must not touch the screen any more.
    const show = (next: Result) => running.current === controller && setResult(next);
    const record = (outcome: Outcome) => recordSend(request, outcome).catch(console.error);
    let url = '';
    let sent = false;
    setShowHistory(false);
    try {
      url = buildRequest(request).url;
      if (!(await requestAccess(url))) {
        show({ type: 'problem', text: `Nothing was sent, because access to ${new URL(url).host} was not allowed. Press Send to be asked again.` });
        return;
      }
      show({ type: 'sending' });
      sent = true;
      const response = await send(request, controller.signal);
      void record({ status: response.status, durationMs: response.durationMs });
      show({ type: 'response', response, id: ++resultId });
    } catch (error) {
      if (sent) void record({ failure: controller.signal.aborted ? 'Cancelled' : 'No response' });
      if (controller.signal.aborted) show({ type: 'problem', text: 'Cancelled.' });
      else if (error instanceof NetworkError) show({ type: 'no-response', url });
      else show({ type: 'problem', text: (error as Error).message });
    } finally {
      if (running.current === controller) running.current = null;
    }
  };

  // Updated on every render, not in an effect: effects run after the repaint, and a quick
  // Cmd/Ctrl+Enter before that would send the request without the last edit.
  const latestRun = useRef(run);
  latestRun.current = run;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      void latestRun.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const openTab = async () => {
    await saveDraft(request);
    await chrome.tabs.create({ url: chrome.runtime.getURL('app.html?tab') });
  };

  const sending = result.type === 'sending';
  const { body } = request;
  const bodyCount = 'fields' in body ? activeFields(body.fields).length : 0;

  return (
    <div class="app">
      <section class="request" aria-label="Request">
        <form
          class="address"
          onSubmit={(e) => {
            e.preventDefault();
            if (sending) running.current?.abort();
            else void run();
          }}
        >
          <div class="toolbar">
            <select aria-label="Method" value={request.method} onChange={(e) => change({ method: e.currentTarget.value })}>
              {[...new Set([...METHODS, request.method])].map((method) => (
                <option key={method}>{method}</option>
              ))}
            </select>
            <span class="push" />
            <button type="button" class="quiet" aria-pressed={showHistory} onClick={() => setShowHistory(!showHistory)}>
              History
            </button>
            <CopyButton label="Copy as curl" text={() => toCurl(request)} />
            {!location.search.includes('tab') && (
              <button type="button" class="quiet" onClick={() => void openTab()}>Open in tab</button>
            )}
          </div>
          <input
            ref={urlInput}
            type="text"
            class="code"
            aria-label="URL"
            placeholder="Enter a URL or paste a curl command"
            spellcheck={false}
            autocomplete="off"
            autofocus
            value={request.url}
            onInput={(e) => change({ url: e.currentTarget.value })}
            onPaste={onPaste}
          />
          <button type="submit" class="primary" title={sending ? '' : 'Send (Cmd or Ctrl + Enter)'}>
            {sending ? 'Cancel' : 'Send'}
          </button>
        </form>

        {notice && (
          <div class="notice" role="status">
            <div>
              {notice.text}{' '}
              {notice.previous && (
                <button type="button" class="link" onClick={() => load(notice.previous!, null)}>Undo</button>
              )}
              {notice.warnings.length > 0 && (
                <ul>
                  {notice.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              )}
            </div>
            <button type="button" class="remove" aria-label="Dismiss" onClick={() => setNotice(null)}>×</button>
          </div>
        )}

        <div class="bar tab-bar">
          <Tabs<Pane>
            label="Request parts"
            current={pane}
            onSelect={setPane}
            tabs={[
              { id: 'headers', text: 'Headers', count: activeFields(request.headers).length },
              { id: 'cookies', text: request.useBrowserCookies ? 'Cookies' : 'Cookies off' },
              { id: 'body', text: 'Body', count: bodyCount },
            ]}
          />
          <button type="button" class="quiet" disabled={isBlank(request)} onClick={clear}>Clear request</button>
        </div>

        <div class="pane" key={loadCount}>
          {pane === 'headers' && (
            <FieldTable label="Header" fields={request.headers} create={(f) => f} suggestions="header-names" onChange={(headers) => change({ headers })} />
          )}
          {pane === 'cookies' && <CookiePane request={request} refresh={result} onChange={change} />}
          {/* Stays mounted, so switching panes keeps what the other body types held. */}
          <div hidden={pane !== 'body'}>
            <BodyPane body={body} onChange={(next) => change({ body: next })} />
          </div>
        </div>
        <datalist id="header-names">
          {COMMON_HEADERS.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </section>

      {showHistory ? (
        <section class="response" aria-label="History">
          <HistoryList onPick={(entry) => replace(entry.request, 'Loaded from history.')} />
        </section>
      ) : result.type === 'response' ? (
        <ResponseView key={result.id} response={result.response} />
      ) : (
        <section class="response" aria-label="Response">
          <div class="empty" role="status">
            {result.type === 'none' && <p>The response will appear here.</p>}
            {result.type === 'sending' && <p>Waiting for a response…</p>}
            {result.type === 'problem' && <p>{result.text}</p>}
            {result.type === 'no-response' && <NoResponse url={result.url} />}
          </div>
        </section>
      )}
    </div>
  );
}

function NoResponse({ url }: { url: string }) {
  const { host, protocol } = new URL(url);
  return (
    <>
      <p class="error">No response from {host}.</p>
      <p>Chrome doesn't say why. The usual causes:</p>
      <ul>
        <li>The server isn't running, or the host or port is wrong.</li>
        {protocol === 'https:' && (
          <li>
            Its certificate isn't trusted. <a href={url} target="_blank" rel="noreferrer">Open the URL in a tab</a> and accept it there first.
          </li>
        )}
        <li>It needs a VPN or another network.</li>
        <li>It redirected to a site you haven't allowed yet.</li>
      </ul>
    </>
  );
}
