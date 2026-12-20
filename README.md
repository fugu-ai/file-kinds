# file-kinds

Classify a download link as a stream, captions, audio, video, document or derived image. Python 3.11+ and Node 22+ use one ordered JSON table and the same fixtures. Neither binding needs a third-party runtime dependency.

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

Rules run in the order listed above. The first extension or content-type match wins. For example an HLS manifest with an audio MIME type stays a stream. A recognized document media type alone defaults to document. Unrecognised links return Python `None` or JavaScript `null`. The filename excludes query strings, fragments and hostnames. Percent escapes stay encoded.

If you already parsed a filename, use Python `table_kind(extension, content_type)` or TypeScript `tableKind(extension, contentType)`. Pass the extension without a dot, or an empty string for no extension. This returns only direct rule matches. For example, an empty extension with `application/pdf` returns None or null here, while the URL classifiers above return document. Both bindings expose the read-only ordered `FILE_KINDS` rules and `FILE_MIME_TOKENS` for building candidate filters.

## Content types

Both classifiers discard parameters after the first semicolon, trim the
media type and lowercase it before comparing the complete `type/subtype`.
For example, `Application/X-PDF; charset=UTF-8` matches the listed PDF
alias. Neither `application/pdf-preview` nor a parameter containing
`application/pdf` matches. A known extension still works independently.

`FILE_MIME_TOKENS` now lists complete media types, including explicit
aliases and all direct rule types. For custom filters use exact membership
after normalization. Unlisted audio and video subtypes no longer match by
prefix. See [the shared rules](file_kinds/rules.json) for the full list.

## WordPress PDF preview names

Python `pdf_preview(url)` and TypeScript `pdfPreview(url)` return
`{"pdf_stem": "report", "family": 1}` for
`/wp-content/uploads/Report-pdf-1-724x1024.jpg`. The family is an integer
(or `None` / `null` without a collision number). Dimensions do not affect it.
The URL classifiers now return `derived_image` for these names before MIME
matching. Check exhaustive TypeScript switches when upgrading.

The helper accepts HTTP(S) URLs and absolute paths containing
`/wp-content/uploads/` or `/app/uploads/`. It checks the filename for
`-pdf[-N][-WxH]` followed by JPG, JPEG or WebP. Query strings, fragments,
percent escapes, semicolons, whitespace, control characters, backslashes,
repeated path separators and dot segments disqualify a match. Collision
numbers must fit a JavaScript safe integer and have at most 16 digits.
A single `0` is valid. Leading zeros such as `01` are refused so distinct
spellings cannot be mistaken for the same collision family.

The comparison key is the basename stem after Unicode NFKC normalization
and case folding. To compare a separate encoded stem, use
`pdf_stem_key(stem)` or `pdfStemKey(stem)`. These fully decode UTF-8 percent
escapes first, returning no key for malformed or still-encoded input after
eight passes. Never decode the URL before checking its eligibility.

A match alone cannot prove that WordPress created the image. Group by
owner and stem, check for the original PDF and treat multiple families
as ambiguous. An original upload can itself be called `Report-pdf.jpg`.

## What it does not do

No network calls, byte inspection, file validation or download policy. Use these hints to route candidate links, never as proof of file contents.

Development checks use `uv sync --frozen`, `uv run pytest -q`, `uv run ruff check .`, `npm test` and `npm run lint`.

[MITNC-1.0](LICENSE)
