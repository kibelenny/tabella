# 01 Architecture

**Status:** In progress

## Parts

| Part | Job |
| --- | --- |
| **App page** (`app.html`) | The whole UI. The side panel and the full tab both load this page. |
| **Service worker** | Makes the toolbar icon open the side panel. |
| **DevTools panel** | Lists the inspected page's API calls and hands one to the app page. |
| **Core** (`src/core/`) | Curl parsing, request building, JSON tree logic. No UI code. |

The app page sends requests itself. The service worker isn't involved, because Chrome can shut it
down when idle, which is a bad fit for slow requests.

```
DevTools panel ──(chrome.storage)──> App page ──fetch──> your API
                                        │
                                        └── chrome.storage: draft, history
```

## The request object

Everything passes around one shape. Curl import, history and DevTools all produce it, and the
editor and the sender both consume it.

```ts
{
  method: 'POST',
  url: 'https://api.example.com/items?page=1',
  headers: [{ name, value, enabled }],
  useBrowserCookies: true,
  body: { type: 'none' | 'json' | 'form-data' | 'urlencoded' | 'raw', ... }
}
```

## Stack

Manifest V3, TypeScript, Preact, Vite. Vitest for unit tests, Playwright for end-to-end tests.
There is no extension framework.

## Permissions

| Permission | Why |
| --- | --- |
| `optional_host_permissions` for http and https | Asked for one site at a time, on the first send |
| `cookies` | Show which cookies will be sent |
| `declarativeNetRequestWithHostAccess` | Set headers that `fetch` won't allow |
| `storage`, `unlimitedStorage` | Draft and history |
| `sidePanel` | The side panel |
