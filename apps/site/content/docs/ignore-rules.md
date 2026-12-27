# Ignore rules

Create `.nanosyncignore` at the sync root **before first import**. It stays on this device and is never synced. `.gitignore` has no effect.

```gitignore
# Local environments and caches
.venv/
__pycache__/
*.pyc
node_modules/
/build/
```

Use an owned regular file, at most 64 KiB, with no group or other write access. An unsafe file or invalid pattern stops sync instead of disabling exclusions.

## Matching rules

| Pattern | Matches |
| --- | --- |
| `.venv/` | Directories named `.venv` at any depth and their descendants. |
| `*.pyc` | Matching basenames at any depth. |
| `/build/` | The root-level `build` directory and descendants only. |
| `project/cache/` | That directory relative to the sync root. |
| `logs/**/debug.txt` | Matching paths below the root-level `logs` directory at any depth. |

- Case-sensitive. Blank lines and whole-line `#` comments are ignored.
- `*` and `?` stay within one path segment; `**` can span segments.
- A trailing `/` matches directories and descendants, not files. A leading or interior `/` anchors to the sync root. The root itself cannot be excluded.
- Exclusions only: no `!`, bracket expressions, escaping, or per-directory rules. Excluding a parent excludes all its children.

## Ignored means untouched, not deleted

| Event | Effect on this device |
| --- | --- |
| Local path is ignored | No scanning, upload, or implied deletion. |
| Remote change at an ignored path | Local files stay untouched. |
| Previously tracked path becomes ignored | Its shared manifest entry stays as it was when this device publishes other work. Other devices can still modify or delete it. |

Ignoring a path does **not** remove existing server data, free server storage, or retract an uploaded secret. Included symlinks, hard links, and special files still cause errors.

## Change rules deliberately

1. Stop watch mode, edit the file, and restart sync. Watch mode reloads rules, but changes during scan or apply can abort the pass.
2. If an interrupted apply is pending, restore its original rules until recovery completes.
3. Before unignoring a previously tracked path, back up or move the local copy and reconcile it with remote data. nanosync won't guess which copy or absence is intentional.

A remote rename from an ignored tracked path to an included path can also block apply. Preserve local files and private state; restore the previous rule to keep unrelated paths syncing while you investigate. Don't delete the marker or journal to force a new import.
