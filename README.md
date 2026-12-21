# file-kinds

Classify a download link as a stream, captions, audio, video, document or (on request) derived image. Python 3.11+ and Node 22+ use one ordered JSON table and the same fixtures. Neither binding needs a third-party runtime dependency.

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
after normalization, or `is_file_content_type(content_type)` /
`isFileContentType(contentType)`. Unlisted audio and video subtypes no
longer match by prefix. See [the shared rules](file_kinds/rules.json) for
the full list.

### Substring mode

Pass `match="substring"` in Python or `{ match: "substring" }` in
TypeScript to `table_kind`, `file_kind` or `is_file_content_type` to
reproduce a substring token table instead. The whole header is lowercased,
parameters included, and matches when it contains a token. Each rule's
`content_type_substrings` decide its kind (`audio/` matches every audio
subtype, so `audio/basic` on `https://example.com/media/file` is audio).
`FILE_MIME_SUBSTRINGS` decides whether a content type alone names a file,
so `application/x-rtf` and
`application/vnd.oasis.opendocument.graphics` count as documents. The two
lists are separate: `dash+xml` alone is a stream kind but not a file type.
Empty or missing content types never match. Substring matching is
permissive by design, so `application/pdf-preview` matches too.

## WordPress PDF preview names

Python `pdf_preview(url)` and TypeScript `pdfPreview(url)` return
`{"pdf_stem": "report", "family": 1}` for
`/wp-content/uploads/Report-pdf-1-724x1024.jpg`. The family is an integer
(or `None` / `null` without a collision number). Dimensions do not affect it.
The URL classifiers return `derived_image` for these names before MIME
matching only when asked: `file_kind(url, mime, derived_images=True)` or
`fileKind(url, mime, { derivedImages: true })`. Without the option (the
default since 0.3.0) such a name is classified like any other link, and
TypeScript narrows the result to `LinkKind`, which excludes `derived_image`.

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

## Check a download

Pass a specific format, extension, media type, filename or URL to
`consistent(promised_kind, first_bytes, content_type=None, mode="compatible", final_url=None)`.
The JavaScript function takes the same arguments in the same order. Use
`bytes` in Python and a `Uint8Array` or `Buffer` in Node. Only the first
4,096 bytes are inspected. Pass the start of the file after transport decoding.

```python
from file_kinds import consistent

head = b"PK\x03\x04"
print(consistent("report.pdf", head))
# {'ok': True, 'observed_kind': 'zip', 'reason': 'compatible_container'}
print(consistent("pdf", head, mode="strict"))
# {'ok': False, 'observed_kind': 'zip', 'reason': 'mismatch'}
```

```ts
import { consistent } from "file-kinds";

const head = Buffer.from("PK\x03\x04");
const result = consistent("report.pdf", head, "application/pdf", "strict");
console.log(result.ok, result.observed_kind, result.reason);
// false zip mismatch
```

The requested and final URLs both contribute hints. A file extension
before a matrix parameter counts, as do URL-decoded `file`, `filename`,
`name`, `mime`, `content-type` and `content_type` query values. Fragments
are ignored. Path escapes stay encoded. A response Content-Type is a
fallback only when no recognised promise exists. Use the original URL
or a specific format for strict checks. The link classifier's `document`
label alone cannot tell a PDF from a spreadsheet.

### Interpreting the result

- Both modes reject empty input (`empty`). Clear HTML in place of a file
  fails with `html_page`, even when the header claims the expected format.
- **Strict** requires the observed format to match every recognised promise.
  A match yields `match`. Unrecognised signatures, conflicting promises
  and broad labels fail with `mismatch`. Unrecognised hints are ignored.
- **Compatible** is the default. Any matching promise suffices (`match`),
  except that a page hint cannot cancel a file hint for an HTML response.
  PDF, ZIP, OLE2 and RTF may substitute for each other (`compatible_container`).
  HTML can satisfy an XML URL (`compatible_page`). The broad `document`
  label covers those four containers, XML, CSV and TSV. `image` and
  `derived_image` cover the four image formats below.
- Compatible mode also passes a nonempty, non-HTML response as `unverified`
  when only a response header is available, no hint is recognised, or a
  CSV, TSV, caption, audio, video or stream promise exists. These inputs
  may lack a recognisable signature. This even permits a different binary
  format for a text promise. Use strict mode if that would be unacceptable.
  Remaining failures use `mismatch`.

### What the bytes can tell you

The [shared format table](file_kinds/signatures.json) lists extensions,
media types and binary prefixes. `observed_kind` is one of the following.

| Value | Evidence |
| --- | --- |
| `pdf` | A complete `%PDF-` within the first 1,024 bytes, including after a UTF-8 or UTF-16 BOM. A leading recognised HTML tag or other binary signature takes priority. |
| `zip` | A ZIP local entry, empty archive or spanning signature. OOXML, macro-enabled Office files and OpenDocument share this family. |
| `ole2`, `rtf` | The OLE compound-file or RTF prefix. Legacy DOC, XLS and PPT share the OLE2 prefix. |
| `png`, `jpeg`, `gif`, `webp`, `gzip` | A matching prefix, including GIF87a or GIF89a, RIFF with WEBP at byte eight, or gzip with the deflate method byte. |
| `html`, `xml` | Opening markup after a BOM, whitespace, complete comments and optional XML declaration. XHTML with an HTML root counts as HTML. |
| `csv`, `tsv` | Two nonblank lines with matching positive delimiter counts outside paired double quotes. Tabs win ties. A single row with a delimiter after a closing markup tag also counts. Document and sign-in tags take precedence over a table. Multiline quoted fields can be missed. |
| `unknown` | No recognised evidence within the supplied prefix. |

A short prefix can pass as soon as the entire signature is present.
Neither mode opens an archive, validates the rest of a file, identifies
the contents of an Office package or proves that a response is safe.

## Scope

No network calls, file I/O on your downloads or retry policy. The link classifiers only inspect URLs and media types. Byte inspection is optional.

Development checks use `uv sync --frozen`, `uv run pytest -q`, `uv run ruff check .`, `npm test` and `npm run lint`.

[MITNC-1.0](LICENSE)
