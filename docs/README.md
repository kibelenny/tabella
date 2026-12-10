# mini-postman docs

A Chrome extension for quickly testing APIs that have no Swagger page. Paste a curl command or
fill in a request, send it with the cookies your browser already has, and read the JSON response
in a collapsible tree.

Each doc covers one process: what you do, what should happen, and how it works. When behaviour
changes, its doc changes in the same commit.

| Doc | Covers | Status |
| --- | --- | --- |
| [01 Architecture](01-architecture.md) | The parts of the extension and how they connect | In progress |
| [02 Sending and cookies](02-sending-and-cookies.md) | Permissions, the cookie toggle, restricted headers | In progress |
| [03 Curl import and export](03-curl.md) | What a pasted curl command turns into | In progress |
| [04 Request editor](04-request-editor.md) | Method, URL, headers and body types | Planned |
| [05 Response and JSON viewer](05-json-viewer.md) | Collapsing, depth, search, copying paths | Planned |
| [06 History and DevTools](06-history-and-devtools.md) | Re-running requests, picking them up from a page | Planned |
| [07 Testing](07-testing.md) | What is automated and what is checked by hand | In progress |

Status is one of **Planned**, **In progress**, or **Done** (built, with its automated tests passing).

## Milestones

Each one ends in a commit.

- [x] 1. Docs
- [x] 2. Project setup, test server, and proof that browser cookies are sent
- [x] 3. Curl import and export
- [ ] 4. Request editor, response view and JSON tree
- [ ] 5. History
- [ ] 6. DevTools panel

## Not in the first version

- Variables and environments (`{{baseUrl}}`)
- Saved collections
- Copying a Bearer token out of the current tab's `localStorage`
- Firefox
