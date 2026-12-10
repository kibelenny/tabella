# 02 Sending and cookies

**Status:** In progress. Cookies and header rules work and are tested; the permission prompt and UI are next.

## First send to a site

1. You press **Send**.
2. If the extension has no access to that site yet, Chrome asks you to allow it.
3. Allow: the request goes out. Deny: nothing is sent, and the app says why.

Access is per host and is remembered. It also exempts these requests from CORS, so the API needs
no special setup.

## The "Use browser cookies" toggle

| Toggle | What is sent |
| --- | --- |
| **On** (default) | The cookies your browser holds for that URL, including HttpOnly ones. A `Cookie` row in the headers table is ignored, and the app says so. |
| **Off** | No browser cookies. If there is a `Cookie` row, exactly that value is sent. |

With the toggle on, the app lists the names of the cookies the browser holds for the URL.

### How

- On: `fetch` with `credentials: 'include'`. Chrome treats the request as same-site because the
  extension has access to the host, so `SameSite=Lax` and `Strict` cookies are included.
- Off: `fetch` with `credentials: 'omit'`, plus the header rule described below.

### Known limits

- A redirect to a site you haven't allowed yet can fail, because CORS applies there.
- If Chrome is set to block third-party cookies, `SameSite` cookies may not be sent. The
  workaround is to turn the toggle off and paste the `Cookie` header.
- Partitioned cookies (CHIPS) belong to another site's context and are not sent.

## Headers that fetch won't set

Browsers don't let `fetch` set `Cookie`, `Origin`, `Referer`, `User-Agent` and a few others.
For those, the app adds a temporary `declarativeNetRequest` rule, sends, then removes the rule.

- The rule matches only requests made by this extension, to that exact URL. Normal browsing is
  unaffected.
- Because the URL must match exactly, a redirect to another address doesn't receive those headers.
- Sends that need a rule run one at a time, so two open windows can't mix up their headers.

**Origin:** Chrome would add `Origin: chrome-extension://…` to POST requests, and servers that
check the origin would reject it. The app removes it unless you set your own, which is what curl does.

**Not possible:** `Host`, `Content-Length` and `Connection` are controlled by the browser.

## GET with a body

Browsers can't send a body with GET or HEAD. The request goes out without it and the app says so.
