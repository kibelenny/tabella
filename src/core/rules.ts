/**
 * Temporary declarativeNetRequest rules, for headers that fetch won't set.
 * They only ever match requests made by this extension.
 */
const BASE_RULE_ID = 1;
const SEND_RULE_ID = 2;
const LOCK = 'header-rule';

type Header = { name: string; value: string };

const condition = (urlFilter?: string): chrome.declarativeNetRequest.RuleCondition => ({
  initiatorDomains: [chrome.runtime.id],
  resourceTypes: ['xmlhttprequest' as chrome.declarativeNetRequest.ResourceType],
  ...(urlFilter && { urlFilter, isUrlFilterCaseSensitive: true }),
});

/** Matches one URL. "^" is special in filters and can't be escaped, so it becomes a wildcard. */
export const exactUrlFilter = (url: string) => `|${url.replaceAll('^', '*')}|`;

/** Without this, Chrome adds "Origin: chrome-extension://…", which servers that check the origin reject. */
const baseRule = (): chrome.declarativeNetRequest.Rule => ({
  id: BASE_RULE_ID,
  priority: 1,
  action: {
    type: 'modifyHeaders' as chrome.declarativeNetRequest.RuleActionType,
    requestHeaders: [{ header: 'origin', operation: 'remove' as chrome.declarativeNetRequest.HeaderOperation }],
  },
  condition: condition(),
});

const sendRule = (url: string, headers: Header[]): chrome.declarativeNetRequest.Rule => ({
  id: SEND_RULE_ID,
  priority: 2,
  action: {
    type: 'modifyHeaders' as chrome.declarativeNetRequest.RuleActionType,
    requestHeaders: headers.map(({ name, value }) => ({
      header: name,
      operation: 'set' as chrome.declarativeNetRequest.HeaderOperation,
      value,
    })),
  },
  condition: condition(exactUrlFilter(url)),
});

const setRules = (...rules: chrome.declarativeNetRequest.Rule[]) =>
  chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [BASE_RULE_ID, SEND_RULE_ID], addRules: rules });

/**
 * Runs `action` with the given headers forced onto requests to `url`.
 * The lock is shared by the side panel and any tabs, so their rules can't mix.
 */
export async function withHeaders<T>(url: string, headers: Header[], signal: AbortSignal, action: () => Promise<T>) {
  if (headers.length === 0) {
    // If the lock is free, any leftover rule came from a window that closed mid-send.
    await navigator.locks.request(LOCK, { ifAvailable: true }, async (lock) => {
      if (lock) await setRules(baseRule());
    });
    return action();
  }
  return navigator.locks.request(LOCK, { signal }, async () => {
    await setRules(baseRule(), sendRule(url, headers));
    try {
      return await action();
    } finally {
      await setRules(baseRule());
    }
  });
}
