# Changelog

## 0.3.0

- Add an opt-in substring match mode to `table_kind`, `file_kind` and the
  new `is_file_content_type` (TypeScript `tableKind`, `fileKind`,
  `isFileContentType` with `{ match: "substring" }`) (#7). It reproduces
  substring token tables such as 0.1.0's: any `audio/` or `video/`
  subtype, macro-enabled and template Office types, OpenDocument
  graphics and `application/x-rtf` match. The tokens live in the shared
  rules as `content_type_substrings` per kind and
  `file_content_type_substrings`, exported as `FILE_MIME_SUBSTRINGS`.
  Exact matching stays the default and is unchanged.
- Breaking: `file_kind` / `fileKind` return `derived_image` only when
  asked with `derived_images=True` / `{ derivedImages: true }`. Without
  it a WordPress PDF preview name is classified like any other link.
  `pdf_preview` / `pdfPreview` are unchanged. TypeScript adds a
  `LinkKind` type for the five rule kinds; `tableKind` and `fileKind`
  without `derivedImages` return it.

## 0.2.0

- Add `consistent` for an optional check of the first 4,096 download
  bytes in both bindings (#5). The default allows interchangeable
  document containers. Strict mode checks the promised signature family.
  Existing link classification is unchanged.
- Add WordPress PDF preview recognition and a normalized stem comparison
  helper in both bindings (#1). Matching upload URLs now return
  `derived_image` even with a document MIME hint. The TypeScript
  `FileKind` union includes this new value. Extension-only rules are unchanged.
- Match complete media types after removing parameters and trimming and
  lowercasing the type (#2). For extensionless links, `application/pdf-preview`,
  `x-application/pdfx`, unlisted audio/video subtypes and MIME-like parameter
  values now return unknown. Explicit aliases such as `application/x-pdf`
  still match. Review filters using `FILE_MIME_TOKENS` or the rules’ content
  types, which now contain full media types instead of substrings.

## 0.1.0

- Classify download links and MIME hints in Python and TypeScript using shared rules.
