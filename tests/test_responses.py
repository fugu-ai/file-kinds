import json
from pathlib import Path

import pytest

from file_kinds import consistent

CASES = json.loads(Path(__file__).with_name("responses.json").read_text())
PASS = {"match", "compatible_container", "compatible_page", "unverified"}


@pytest.mark.parametrize("case", CASES)
def test_response(case):
    body = bytes.fromhex(case["hex"]) if "hex" in case else case["text"].encode()
    for mode in ("compatible", "strict"):
        reason = case.get(mode, case["reason"])
        result = consistent(
            case["kind"], body, case.get("type"), mode, case.get("final")
        )
        assert result == {
            "ok": reason in PASS,
            "observed_kind": case["observed"],
            "reason": reason,
        }


def test_mode_and_window():
    assert consistent("pdf", b"PK\x03\x04")["ok"]
    with pytest.raises(ValueError):
        consistent("pdf", b"PK\x03\x04", mode="lenient")
    assert consistent("pdf", b" " * 1019 + b"%PDF-")["ok"]
    assert not consistent("pdf", b" " * 1020 + b"%PDF-")["ok"]
    assert consistent("pdf", b" " * 4096 + b"<html>")["observed_kind"] == "unknown"
