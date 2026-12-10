import { toStored } from './draft';
import type { ApiRequest } from './request';

/** A request on its way from the DevTools panel to the app. Session storage is in memory only. */
export type Handoff = { at: number; request: ApiRequest; warnings: string[] };

/** How long a page that has just opened still picks up a request. */
const FRESH_MS = 10_000;

/** Must be called directly from a click, or Chrome refuses to open the side panel. */
export async function handOff(request: ApiRequest, warnings: string[], tabId: number) {
  const opened = chrome.sidePanel.open({ tabId });
  const handoff: Handoff = { at: Date.now(), request: toStored(request), warnings };
  await chrome.storage.session.set({ handoff });
  await opened.catch(() => chrome.tabs.create({ url: chrome.runtime.getURL('app.html?tab') }));
}

/** Calls back with requests sent over now or just before this page opened. Returns a function that stops it. */
export function onHandoff(receive: (handoff: Handoff) => void): () => void {
  let last = 0;
  const accept = (handoff: Handoff | undefined) => {
    if (!handoff || handoff.at <= last || Date.now() - handoff.at > FRESH_MS) return;
    last = handoff.at;
    receive(handoff);
  };
  const onChanged = (changes: Record<string, chrome.storage.StorageChange>) => {
    // A tab in the background keeps its request.
    if (document.visibilityState === 'visible') accept(changes.handoff?.newValue as Handoff | undefined);
  };
  chrome.storage.session.onChanged.addListener(onChanged);
  void chrome.storage.session.get('handoff').then(({ handoff }) => accept(handoff as Handoff | undefined));
  return () => chrome.storage.session.onChanged.removeListener(onChanged);
}
