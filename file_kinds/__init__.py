"""Classify candidate download links by their path and declared content type."""

import json
import re
import unicodedata
from importlib.resources import files
from types import MappingProxyType
from urllib.parse import unquote

__all__ = [
    "FILE_KINDS",
    "FILE_MIME_TOKENS",
    "file_kind",
    "pdf_preview",
    "pdf_stem_key",
    "table_kind",
]

_RULES = json.loads(
    files(__package__).joinpath("rules.json").read_text(encoding="utf-8")
)


FILE_KINDS = tuple(
    MappingProxyType(
        {
            "kind": rule["kind"],
            "extensions": tuple(rule["extensions"]),
            "content_types": tuple(rule["content_types"]),
        }
    )
    for rule in _RULES["kinds"]
)
FILE_MIME_TOKENS = tuple(_RULES["file_content_type_tokens"]) + tuple(
    mime for rule in FILE_KINDS for mime in rule["content_types"]
)


def _media_type(content_type: str | None) -> str:
    return (content_type or "").partition(";")[0].strip().lower()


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
