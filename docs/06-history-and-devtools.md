# 06 History and DevTools

**Status:** Done. The DevTools panel still needs a check by hand inside real DevTools, see [07](07-testing.md).

## History

- Every send is recorded with its time, status and duration, including failed and cancelled ones. The latest 100
  are kept.
- Clicking an entry loads it into the editor. It doesn't send until you press **Send**.
- Sending the same request again updates its entry instead of adding another.
- You can delete one entry or clear them all.

Responses aren't stored. Files can't be stored either, so a form-data entry asks you to pick them again.

**Privacy:** history lives in `chrome.storage.local` on this machine, unencrypted. It includes the
headers you typed, such as `Authorization`. Browser cookies are never saved.

## DevTools panel

For finding out how an undocumented API works:

1. Open DevTools on the app you're looking at and choose the **mini-postman** tab.
2. Use the page. Its fetch and XHR calls appear in a list that you can filter.
3. Press **Use** on one. It opens in mini-postman, ready to edit and send.

Calls made before DevTools was opened may be missing. Reload the page to catch them.

Browser-managed headers are switched off, as with curl import. The captured `Cookie` header is left
out and browser cookies stay on, so the request uses your current session and not an old one.

### How

The panel converts the DevTools record (HAR format) into the request object, writes it to
`chrome.storage.session` (memory only), and opens the side panel, or a tab if Chrome refuses. Any app page
that is visible, or that opens within 10 seconds, loads it.
