"""Compare a download's first bytes with its stated format."""

import json
import re
from importlib.resources import files
from typing import Literal, TypedDict
from urllib.parse import parse_qsl

from ._rules import FILE_KINDS, _media_type

_FORMATS = json.loads(files(__package__).joinpath("signatures.json").read_text("utf-8"))
_EXT = {ext: row["kind"] for row in FILE_KINDS for ext in row["extensions"]}
_MIME = {mime: row["kind"] for row in FILE_KINDS for mime in row["content_types"]}
_PREFIXES = {}
for _kind, _spec in _FORMATS.items():
    _EXT.update(dict.fromkeys(_spec["extensions"], _kind))
    _MIME.update(dict.fromkeys(_spec["types"], _kind))
    for _hex in _spec.get("prefixes", []):
        _PREFIXES[bytes.fromhex(_hex)] = _kind

_CONTAINERS = {"pdf", "zip", "ole2", "rtf"}
_IMAGES = {"png", "jpeg", "gif", "webp"}
_UNVERIFIED = {"csv", "tsv", "captions", "audio", "video", "stream"}
_GROUPS = {
    "document": _CONTAINERS | {"xml", "csv", "tsv"},
    "derived_image": _IMAGES,
    "image": _IMAGES,
}
_DOCUMENT = re.compile(
    r"<(?:!doctype\s+html|html|head|body|form|input|script|iframe|noscript|meta|style)[\s>/]"
)
_FRAGMENT = re.compile(
    r"<(?:title|link|frameset|button|div|span|p|a|table|h[1-6]|center|br|img)[\s>/]"
)


class _Result(TypedDict):
    ok: bool
    observed_kind: str
    reason: str


def _promises(value: str) -> set[str]:
    """Collect all path, query filename and query media hints without parsing hosts."""
    value = value.strip().lower()
    if value in _GROUPS or value in _UNVERIFIED:
        return {value}
    if value.removeprefix(".") in _EXT:
        return {_EXT[value.removeprefix(".")]}
    if _media_type(value) in _MIME:
        return {_MIME[_media_type(value)]}

    path, _, query = value.partition("#")[0].replace("&amp;", "&").partition("?")
    path = re.sub(r"^(?:[a-z][a-z0-9+.-]*:)?//[^/]*", "", path)
    # A semicolon can be both part of the name and a matrix parameter boundary.
    matches = set()
    for part in path.rsplit("/", 1)[-1].split(";"):
        ext = part.rpartition(".")[2] if "." in part else ""
        if ext in _EXT:
            matches.add(_EXT[ext])
    for key, raw in parse_qsl(query):
        if key in ("name", "filename", "file"):
            name = raw.partition("?")[0].rsplit("/", 1)[-1].lower()
            if "." in name and (ext := name.rpartition(".")[2]) in _EXT:
                matches.add(_EXT[ext])
        elif (
            key in ("mime", "content-type", "content_type")
            and (mime := _media_type(raw)) in _MIME
        ):
            matches.add(_MIME[mime])
    return matches


def _table(text: str) -> str | None:
    """Count delimiters outside quoted fields on the first two nonblank lines."""
    if "\x00" in text:
        return None
    rows = []
    for line in re.split(r"\r\n?|\n", text):
        if not line.strip():
            continue
        parts = line.split('"')
        if len(parts) % 2 == 0:
            return None
        rows.append("".join(parts[::2]))
        if len(rows) == 2:
            break
    if len(rows) == 1 and (cell := re.search(r"</[a-zA-Z0-9]+> *([,\t])", rows[0])):
        return "csv" if cell[1] == "," else "tsv"
    if len(rows) == 2:
        for sep, kind in (("\t", "tsv"), (",", "csv")):
            if rows[0].count(sep) == rows[1].count(sep) > 0:
                return kind
    return None


def _observe(head: bytes) -> str:
    for prefix, kind in _PREFIXES.items():
        if head.startswith(prefix):
            return kind
    if head.startswith(b"RIFF") and head[8:12] == b"WEBP":
        return "webp"

    if head.startswith((b"\xff\xfe", b"\xfe\xff")):
        # Some writers prefix ordinary ASCII bytes with a UTF-16 mark.
        encoding = "utf-16" if b"\0" in head[2:6] else "utf-8"
        text = (head if encoding == "utf-16" else head[2:]).decode(encoding, "replace")
    else:
        text = head.decode("utf-8-sig", "replace")
    start = text.lstrip().lower()
    xml = False
    while preamble := re.match(r"<!--.*?-->|<\?xml[^>]*\?>", start, re.DOTALL):
        xml |= start.startswith("<?xml")
        start = start[preamble.end() :].lstrip()
    if _DOCUMENT.match(start):
        return "html"
    if not _FRAGMENT.match(start) and b"%PDF-" in head[:1024]:
        return "pdf"
    if xml:
        return "xml"
    if table := _table(text):
        return table
    if _FRAGMENT.match(start):
        return "html"
    if re.match(r"<[a-z_:][\w.:-]*[\s>/]", start):
        return "xml"
    return "unknown"


def consistent(
    promised_kind: str,
    first_bytes: bytes,
    content_type: str | None = None,
    mode: Literal["compatible", "strict"] = "compatible",
    final_url: str | None = None,
) -> _Result:
    """Check a format, filename or URL against up to 4096 bytes of a response."""
    if mode not in ("compatible", "strict"):
        raise ValueError("mode must be compatible or strict")
    head = first_bytes[:4096]
    seen = _observe(head)
    promises = _promises(promised_kind) | _promises(final_url or "")
    hint = _MIME.get(_media_type(content_type))
    expected = promises or ({hint} if hint else set())

    def result(ok: bool, reason: str) -> _Result:
        return {"ok": ok, "observed_kind": seen, "reason": reason}

    if not head:
        return result(False, "empty")
    if expected == {seen}:
        return result(True, "match")
    if seen == "html":
        if mode == "compatible" and "xml" in expected and expected <= {"xml", "html"}:
            return result(True, "compatible_page")
        return result(False, "html_page")
    if mode == "strict":
        return result(False, "mismatch")
    if seen in expected or any(seen in _GROUPS.get(k, ()) for k in expected):
        return result(True, "match")
    if seen in _CONTAINERS and expected & _CONTAINERS:
        return result(True, "compatible_container")
    # Media and text can lack a signature. A response header alone can be wrong.
    if not promises or promises & _UNVERIFIED:
        return result(True, "unverified")
    return result(False, "mismatch")
