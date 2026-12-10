# 04 Request editor

**Status:** Done

## Layout

- **Side panel:** one column, request above response.
- **Full tab:** two columns, request on the left, response on the right. **Open in tab** carries the
  current request over.

The request you're working on is saved as you type, so closing the panel doesn't lose it.

## Fields

- **Method and URL.** `Cmd/Ctrl+Enter` sends from anywhere. Without a scheme, `localhost` and IP
  addresses get `http://` and everything else gets `https://`.
- **Headers.** Rows with an on/off checkbox. An empty row is always available at the bottom.
- **Cookies.** The toggle from [02](02-sending-and-cookies.md).
- **Body.** One of the types below.

| Body type | Editor | Content-Type |
| --- | --- | --- |
| None | – | – |
| JSON | Text, a **Format** button, and the error position when invalid | `application/json` |
| form-data | Rows of text or file | Set by the browser, as it has to generate the boundary |
| urlencoded | Rows of text | `application/x-www-form-urlencoded` |
| Raw | Text | Only what you set in headers |

Switching the body type and back keeps what you typed.

For JSON and urlencoded, a `Content-Type` row of your own wins. Invalid JSON can still be sent, since
testing how an API handles bad input is a fair use.

## Clearing a request

**Clear request** empties everything: method, URL, headers, body, the cookie toggle and the response on screen.
**Undo** brings the request back. History is not affected.

## Replacing a request

Importing a curl command, opening a history entry or sending one over from DevTools replaces the
current request. An **Undo** link brings the previous one back.
