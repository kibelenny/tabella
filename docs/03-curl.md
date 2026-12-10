# 03 Curl import and export

**Status:** In progress. The parser and exporter are done and tested; the paste and copy buttons come with the editor.

## Import

1. Paste a curl command into the URL field.
2. The method, URL, headers, body and cookie toggle are filled in.
3. Anything that couldn't be carried over is listed as a warning. Nothing is dropped silently.

The main target is Chrome DevTools' **Copy as cURL (bash)**. The Windows `cmd` format is not supported
and gets a clear error.

### What maps to what

| In the curl command | In the editor |
| --- | --- |
| `-X`, `-I` | Method. Without one: POST if there is data, otherwise GET |
| `-H` | Header row |
| `-d`, `--data-raw`, `--data-binary`, `--json` | JSON body if the content type is JSON, form fields if it is urlencoded, otherwise raw text |
| `--data-urlencode` | Encoded the way curl does, then treated like `-d` |
| `-F` | form-data row. `@file` becomes a row asking you to pick the file |
| `-G` | Data moves to the query string |
| `-u`, or `user:pass@` in the URL | `Authorization: Basic …` |
| `-b`, `-H 'Cookie: …'` | `Cookie` header row, and browser cookies are turned **off** |
| `-A`, `-e` | `User-Agent`, `Referer` |
| `-s`, `-k`, `-L`, `-i`, `--compressed` and similar | Ignored, as they don't change the request |
| Any other flag | Ignored, with a warning |

JSON sent with plain `-d` and no JSON `Content-Type` stays raw text with a form content type, because that is
what curl really sends. The app warns you, since it's usually a mistake.

Shell variables such as `$TOKEN` are kept as text, with a warning. Anything after the command (`| jq`) is ignored.

Two special cases for DevTools output:

- Headers the browser manages (`sec-*`, `accept-encoding`, `content-length` and so on) are imported
  switched off, so you can see them but they aren't sent.
- Multipart bodies, which DevTools copies as one long raw string, are turned back into form-data rows.

## Export

**Copy as curl** produces a bash command for the current request. Browser cookies are not written
into it, so sharing the command doesn't share your session. A `Cookie` row is included when the
toggle is off, because you typed it yourself.

## How

A small parser of our own: split the text into words using bash quoting rules (`'…'`, `"…"`, `$'…'`,
backslash line breaks), then walk the flags. It never runs anything or expands variables.
