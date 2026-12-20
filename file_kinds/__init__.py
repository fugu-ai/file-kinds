"""Classify candidate download links by their path and declared content type."""

import re
import unicodedata
from urllib.parse import unquote

from ._consistent import consistent
from ._rules import FILE_KINDS, FILE_MIME_TOKENS, _media_type

__all__ = [
    "FILE_KINDS",
    "FILE_MIME_TOKENS",
    "consistent",
    "file_kind",
    "pdf_preview",
    "pdf_stem_key",
    "table_kind",
]


def table_kind(extension: str, content_type: str | None = None) -> str | None:
    """Match an extension without a dot and a MIME hint, without a generic document fallback."""
    ext = extension.lower()
    mime = _media_type(content_type)
    for rule in FILE_KINDS:
        if ext in rule["extensions"] or mime in rule["content_types"]:
            return rule["kind"]
    return None


def file_kind(url: str, content_type: str | None = None) -> str | None:
    """Return the first matching kind, or None when no rule matches."""
    if pdf_preview(url) is not None:
        return "derived_image"
    path = re.sub(
        r"^(?:[A-Za-z][A-Za-z0-9+.\-]*:)?//[^/]*",
        "",
        url.partition("?")[0].partition("#")[0],
    )
    name = path.rsplit("/", 1)[-1].lower()
    stem, _, ext = name.rpartition(".")
    kind = table_kind(ext if stem else "", content_type)
    if kind:
        return kind
    mime = _media_type(content_type)
    if mime in FILE_MIME_TOKENS:
        return "document"
    return None


def pdf_stem_key(stem: str) -> str | None:
    """Decode a comparison stem, then normalize and case-fold it."""
    for _ in range(8):
        if "%" not in stem:
            break
        if re.search(r"%(?![0-9a-fA-F]{2})", stem):
            return None
        try:
            stem = unquote(stem, errors="strict")
        except UnicodeDecodeError:
            return None
    if "%" in stem:
        return None
    return unicodedata.normalize("NFKC", stem).casefold()


def pdf_preview(url: str) -> dict[str, str | int | None] | None:
    """Recognize a WordPress PDF preview name without inferring its origin."""
    if re.search(r"[?#%;\\\s\x00-\x1f\x7f-\x9f\ufeff]", url):
        return None
    # Inspect the original path before a URL parser can collapse dot segments.
    path = re.sub(r"^https?://[^/]+", "", url, flags=re.IGNORECASE | re.ASCII)
    if (
        not path.startswith("/")
        or "//" in path
        or any(s in (".", "..") for s in path.split("/"))
    ):
        return None
    if not re.search(r"/(?:wp-content|app)/uploads/", path, re.IGNORECASE | re.ASCII):
        return None
    match = re.fullmatch(
        r"(.+)-pdf(?:-(0|[1-9][0-9]*))?(?:-[0-9]+x[0-9]+)?\.(?:jpe?g|webp)",
        path.rsplit("/", 1)[-1],
        re.IGNORECASE | re.ASCII,
    )
    if not match:
        return None
    digits = match[2]
    if digits and (len(digits) > 16 or int(digits) > 2**53 - 1):
        return None
    return {
        "pdf_stem": pdf_stem_key(match[1]),
        "family": int(digits) if digits else None,
    }
