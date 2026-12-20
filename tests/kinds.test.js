import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
	FILE_KINDS,
	FILE_MIME_TOKENS,
	fileKind,
	pdfPreview,
	pdfStemKey,
	tableKind,
} from "file-kinds";
const cases = JSON.parse(
	readFileSync(new URL("./cases.json", import.meta.url), "utf8"),
);
for (const c of cases) {
	test(`${c.stem ?? c.url} ${c.content_type ?? ""}`, () => {
		assert.deepEqual(pdfPreview(c.url), c.preview ?? null);
		if ("stem" in c) assert.equal(pdfStemKey(c.stem), c.key);
		assert.equal(fileKind(c.url, c.content_type), c.kind);
	});
}

test("ordered rules and document fallback", () => {
	assert.deepEqual(
		FILE_KINDS.map((rule) => rule.kind),
		["stream", "captions", "audio", "video", "document"],
	);
	for (const rule of FILE_KINDS) {
		for (const ext of rule.extensions)
			assert.equal(tableKind(ext.toUpperCase()), rule.kind);
		for (const mime of rule.content_types)
			assert.equal(tableKind("", mime.toUpperCase()), rule.kind);
	}
	assert.ok(FILE_MIME_TOKENS.includes("application/pdf"));
	for (const mime of FILE_MIME_TOKENS) {
		assert.ok(fileKind("", ` ${mime.toUpperCase()} ; charset=utf-8`));
		assert.equal(fileKind("", `${mime}-preview`), null);
		assert.equal(fileKind("", `x-${mime}`), null);
		assert.equal(tableKind("", `${mime}-preview`), null);
	}
	assert.equal(tableKind("", "application/pdf"), null);
	assert.equal(fileKind("", "application/pdf"), "document");
	assert.equal(tableKind("mp4", "audio/mpeg"), "audio");
	assert.equal(tableKind("unknown"), null);
});
