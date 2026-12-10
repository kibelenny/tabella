# mini-postman

A Chrome extension for quickly testing APIs. Paste a curl command or fill in a request, send it with the
cookies your browser already has, and read the JSON in a collapsible tree.

## Install

1. `npm install && npm run build`
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and pick the `dist` folder.
4. Click the mini-postman icon in the toolbar to open the side panel.

After pulling changes, run `npm run build` again and press the reload button on the extension's card.

## Develop

| Command | Does |
| --- | --- |
| `npm run dev` | Rebuilds `dist` on every change |
| `npm test` | Unit tests |
| `npm run test:e2e` | Tests the built extension in Chromium. Run `npx playwright install chromium` once first |

How everything is meant to work is in [docs](docs/README.md).
