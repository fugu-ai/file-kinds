# Changelog

## Unreleased

- Add WordPress PDF preview recognition and a normalized stem comparison
  helper in both bindings (#1). Matching upload URLs now return
  `derived_image` even with a document MIME hint. The TypeScript
  `FileKind` union includes this new value. Extension-only rules are unchanged.
