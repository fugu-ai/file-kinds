# Changelog

## Unreleased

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
