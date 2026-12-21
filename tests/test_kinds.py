import json
from pathlib import Path

import pytest

from file_kinds import (
    FILE_KINDS,
    FILE_MIME_SUBSTRINGS,
    FILE_MIME_TOKENS,
    file_kind,
    is_file_content_type,
    pdf_preview,
    pdf_stem_key,
    table_kind,
)

CASES = json.loads(Path(__file__).with_name("cases.json").read_text())


@pytest.mark.parametrize("case", CASES)
def test_kind(case):
    assert pdf_preview(case["url"]) == case.get("preview")
    if "stem" in case:
        assert pdf_stem_key(case["stem"]) == case["key"]
    match = case.get("match", "exact")
    derived = case.get("derived_images", False)
    ct = case.get("content_type")
    assert (
        file_kind(case["url"], ct, match=match, derived_images=derived) == case["kind"]
    )
    if "file_content_type" in case:
        assert is_file_content_type(ct, match=match) == case["file_content_type"]


def test_ordered_rules_and_document_fallback():
    assert tuple(rule["kind"] for rule in FILE_KINDS) == (
        "stream",
        "captions",
        "audio",
        "video",
        "document",
    )
    for rule in FILE_KINDS:
        for ext in rule["extensions"]:
            assert table_kind(ext.upper()) == rule["kind"]
        for mime in rule["content_types"]:
            assert table_kind("", mime.upper()) == rule["kind"]
    assert "application/pdf" in FILE_MIME_TOKENS
    for mime in FILE_MIME_TOKENS:
        assert file_kind("", f" {mime.upper()} ; charset=utf-8")
        assert file_kind("", f"{mime}-preview") is None
        assert file_kind("", f"x-{mime}") is None
        assert table_kind("", f"{mime}-preview") is None
    assert table_kind("", "application/pdf") is None
    assert file_kind("", "application/pdf") == "document"
    assert table_kind("mp4", "audio/mpeg") == "audio"
    assert table_kind("unknown") is None


def test_substring_rules_match_tokens_anywhere_in_the_header():
    for rule in FILE_KINDS:
        for token in rule["content_type_substrings"]:
            assert (
                table_kind("", f"X/{token.upper()}; q=1", match="substring")
                == rule["kind"]
            )
    for token in FILE_MIME_SUBSTRINGS:
        assert is_file_content_type(f"x-{token}", match="substring")
    assert table_kind("", None, match="substring") is None
    assert not is_file_content_type(None, match="substring")


def test_unknown_match_mode_is_refused():
    with pytest.raises(ValueError):
        table_kind("pdf", match="prefix")
