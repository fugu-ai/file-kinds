# Changelog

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
