# file-kinds

Classify a download link as a stream, captions, audio, video or document. Python 3.11+ and Node 22+ use one ordered JSON table and the same fixtures. Neither binding needs a third-party runtime dependency.

In a Python virtual environment run `uv pip install .` from this directory.

```python
from file_kinds import file_kind

links = [
    ("call.m3u8", "audio/mpegurl"),
    ("slides.PDF?version=2", None),
    ("track", "text/vtt"),
    ("article", "text/html"),
]
for url, mime in links:
    print(url, file_kind(url, mime) or "unknown")
```

For TypeScript run `npm ci --min-release-age=2` and `npm run build` here, then `npm install --min-release-age=2 /path/to/file-kinds` in the consuming project.

```ts
import { fileKind } from "file-kinds";
const links = [
  ["call.m3u8", "audio/mpegurl"],
  ["slides.PDF?version=2", null],
  ["track", "text/vtt"],
  ["article", "text/html"],
] as const;
for (const [url, mime] of links) {
  console.log(url, fileKind(url, mime) ?? "unknown");
}
```

Rules run in the order listed above. The first extension or content-type match wins. For example an HLS manifest with an audio MIME type stays a stream. A recognised file MIME token alone defaults to document. Unrecognised links return Python `None` or JavaScript `null`. The filename excludes query strings, fragments and hostnames. Percent escapes stay encoded.

If you already parsed a filename, use Python `table_kind(extension, content_type)` or TypeScript `tableKind(extension, contentType)`. Pass the extension without a dot, or an empty string for no extension. This returns only direct rule matches. For example, an empty extension with `application/pdf` returns None or null here, while the URL classifiers above return document. Both bindings expose the read-only ordered `FILE_KINDS` rules and `FILE_MIME_TOKENS` for building candidate filters.

## What it does not do

No network calls, byte inspection, file validation or download policy. Content-type tokens are substring hints. Use these hints to route candidate links, never as proof of file contents.

Development checks use `uv sync --frozen`, `uv run pytest -q`, `uv run ruff check .`, `npm test` and `npm run lint`.

[MITNC-1.0](LICENSE)
