# Tabella

A Chrome extension for quickly testing APIs that have no Swagger page. Paste a curl command or fill in a
request, send it with the cookies your browser already has, and read the JSON in a collapsible tree.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/tab-dark.png">
  <img src="docs/images/tab-light.png" alt="Tabella in a full tab: a POST request with a JSON body on the left, and the response as a collapsible tree on the right">
</picture>

It opens in Chrome's side panel, next to the app you're working on, or in a full tab when you need more room.

| Import and send | Use your browser's cookies | Go back to earlier requests |
| --- | --- | --- |
| <img src="docs/images/panel-request.png" width="270" alt="Side panel with an imported curl command, its JSON body and the response tree"> | <img src="docs/images/panel-cookies.png" width="270" alt="Side panel listing the browser's cookies for the site, with a search match highlighted in the response"> | <img src="docs/images/panel-history.png" width="270" alt="Side panel with the headers table above a list of earlier requests and their statuses"> |

### Find out how an API works

Open DevTools on any page and choose the **Tabella** tab. It lists the API calls the page makes, so you can see
how an app talks to its server.

<img src="docs/images/devtools-calls.png" alt="A demo shop's orders page, with DevTools open below it on the Tabella tab, listing four API calls such as POST /v1/orders/search, each with a Use button">

Press **Use** on one, and it opens in the side panel, ready to change and send again.

<img src="docs/images/devtools-use.png" alt="The same page, with a GET request for a customer loaded into the Tabella side panel on the right, its headers listed and browser-managed ones switched off">

## Features

- **Curl import and export.** Paste a command, such as "Copy as cURL (bash)" from DevTools, into the URL field.
  Anything that can't be carried over is listed as a warning.
- **Browser cookies.** Requests use your logged-in session, including HttpOnly cookies. Turn that off to send your
  own `Cookie` header, or none.
- **Bodies.** JSON, form-data with files, urlencoded and raw text.
- **JSON tree.** Collapse nodes, open everything to a depth, search, and copy paths like `data[0].customer.email`.
  It stays quick with responses of several MB, and large IDs keep their exact digits.
- **History.** The last 100 requests, ready to load again.
- **DevTools tab.** Lists the API calls a page makes. Press **Use** on one to open it in Tabella.

## Install

You need Node.js 22.12 or later and Chrome 123 or later.

1. Download and build it:

   ```sh
   git clone https://github.com/kibelenny/tabella.git
   cd tabella
   npm install
   npm run build
   ```

2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and pick the `dist` folder.
4. Click the Tabella icon in the toolbar.

To update, run `git pull`, `npm install` and `npm run build`, then press the reload button on the extension's card.

## Use

1. Type a URL, or paste a curl command into the URL field.
2. Press **Send**, or `Cmd/Ctrl+Enter`. Chrome asks for access the first time you send to a site.
3. Click objects and arrays in the response to open or close them. Select a row to copy its path or value.

**Clear request** empties everything, and **Undo** brings it back.

## Privacy

- Requests go straight from your browser to the API. There is no server in between and no tracking.
- The extension can only reach sites you have allowed, one at a time.
- History and the current request are stored **unencrypted** on your machine, including any `Authorization` or
  `Cookie` headers in them. Your browser's own cookies are never saved or put into an exported curl command.

## Limits

These come from the browser:

- GET and HEAD requests can't have a body.
- `Host`, `Content-Length` and `Connection` can't be changed, and `Set-Cookie` isn't shown in responses.
- If Chrome is set to block third-party cookies, some login cookies may not be sent. Turn browser cookies off and
  paste the `Cookie` header instead.

## Develop

| Command | Does |
| --- | --- |
| `npm run dev` | Rebuilds `dist` on every change |
| `npm test` | Unit tests |
| `npm run test:e2e` | Tests the built extension in Chromium. Run `npx playwright install chromium` once first |
| `npm run demo` | Starts a demo shop at http://localhost:3000 to try Tabella on, including the DevTools tab |
| `npm run screenshots` | Retakes the screenshots above, using the demo shop |

Built with TypeScript, Preact and Vite. How each part is meant to work is described in [docs](docs/README.md).

## Licence

[MIT](LICENSE)
