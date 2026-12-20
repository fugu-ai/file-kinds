"""Classify candidate download links by their path and declared content type."""

import json
import re
from importlib.resources import files
from types import MappingProxyType

__all__ = ["FILE_KINDS", "FILE_MIME_TOKENS", "file_kind", "table_kind"]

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
FILE_MIME_TOKENS = tuple(_RULES["file_content_type_tokens"])


def table_kind(extension: str, content_type: str | None = None) -> str | None:
    """Match an extension without a dot and a MIME hint, without a generic document fallback."""
    ext = extension.lower()
    mime = (content_type or "").lower()
    for rule in FILE_KINDS:
        if ext in rule["extensions"] or any(t in mime for t in rule["content_types"]):
            return rule["kind"]
    return None


def file_kind(url: str, content_type: str | None = None) -> str | None:
    """Return the first matching kind, or None when no rule matches."""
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
    mime = (content_type or "").lower()
    if any(t in mime for t in FILE_MIME_TOKENS):
        return "document"
    return None
