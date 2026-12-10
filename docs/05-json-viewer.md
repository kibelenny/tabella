# 05 Response and JSON viewer

**Status:** Done

## What you see

Status, time and size at the top, then four views:

| View | Shows |
| --- | --- |
| **Tree** | Collapsible JSON. The default when the response is valid JSON |
| **Pretty** | Indented text |
| **Raw** | The response exactly as received. Files that aren't text get a **Save file** button |
| **Headers** | Response headers. `Set-Cookie` is missing because browsers hide it from code |

If no response arrives (DNS failure, refused connection, bad certificate), the app shows an error.
Chrome gives the same vague message for all of these, so the app lists the likely causes.

## Using the tree

- Click an object or array to open or close it. Closed ones show a summary: `{…} 12 keys`,
  `[…] 340 items`.
- **Depth 1 / 2 / 3 / All** opens everything to that level and closes the rest.
- Select a row to see its path and full value, with buttons to copy either. Paths look like
  `data.items[3].id`.
- Search matches keys and values, opens whatever hides a match, and steps through results
  (`Enter`, `Shift+Enter`).
- With the tree focused, arrow keys move between rows and open or close them.

## How

- The tree is flattened to a list of visible rows, and only the rows on screen are drawn. That keeps
  responses of several MB usable, even fully expanded.
- Large numbers keep their exact digits. Plain `JSON.parse` would turn the ID `9007199254740993` into
  `9007199254740992`.
