# 07 Testing

**Status:** Done

| Command | Runs |
| --- | --- |
| `npm test` | Unit tests |
| `npm run test:e2e` | Builds the extension and tests it in a real Chromium |

## Unit tests

Curl parsing and export, body building, JSON tree logic, history rules, HAR conversion.

The curl tests also run commands through the real `curl` and check that our version of the request reaches the
server looking the same.

## End-to-end tests

Playwright loads the built extension into its own Chromium, next to a small local server:

| Route | Purpose |
| --- | --- |
| `/set-cookie` | Sets HttpOnly, `SameSite=Lax` and `SameSite=Strict` cookies |
| `/echo` | Returns the method, headers, cookies and body it received |
| `/redirect` | Redirects to another host, to check that headers don't leak |
| `/big` | Several MB of JSON |
| `/status/:code`, `/slow` | Errors, timing and cancelling |

The tests check what the *server received*, not what the UI claims it sent.

The test build differs from the real one in one way: it has access to `localhost` and `127.0.0.1` from
the start, because Playwright can't click Chrome's permission prompt.

The DevTools panel is tested as an ordinary page with a stand-in for Chrome's DevTools API. The conversion is
tested with records captured from real DevTools.

`npm run screenshots` retakes the README screenshots in `docs/images`. Run it after changing how the app looks.
It needs port 3000 to be free.

## Checked by hand

`npm run demo` starts a small shop at http://localhost:3000 whose page calls an API, which is handy for the
DevTools checks. The API answers 401 without the page's session cookie, so it also shows the cookie toggle.

Load the extension first: `npm run build`, then `chrome://extensions` → Developer mode → **Load unpacked** → `dist/`.

- [ ] First send to a new site shows the permission prompt; allowing and denying both behave as in [02](02-sending-and-cookies.md)
- [ ] The toolbar icon opens the side panel, and the layout works at its narrowest width
- [ ] **Open in tab** carries the request over
- [x] The DevTools panel lists calls, and **Use** opens one in the app (checked 11 Dec 2026 against the demo shop)
- [ ] A real service with cookie login returns logged-in data with the toggle on
- [ ] The same service returns logged-out data with the toggle off
