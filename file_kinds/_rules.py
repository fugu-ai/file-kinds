import json
from importlib.resources import files
from types import MappingProxyType

_RULES = json.loads(
    files(__package__).joinpath("rules.json").read_text(encoding="utf-8")
)


FILE_KINDS = tuple(
    MappingProxyType(
        {
            "kind": rule["kind"],
            "extensions": tuple(rule["extensions"]),
            "content_types": tuple(rule["content_types"]),
            "content_type_substrings": tuple(rule["content_type_substrings"]),
        }
    )
    for rule in _RULES["kinds"]
)
FILE_MIME_TOKENS = tuple(_RULES["file_content_type_tokens"]) + tuple(
    mime for rule in FILE_KINDS for mime in rule["content_types"]
)

FILE_MIME_SUBSTRINGS = tuple(_RULES["file_content_type_substrings"])


def _media_type(content_type: str | None) -> str:
    return (content_type or "").partition(";")[0].strip().lower()
