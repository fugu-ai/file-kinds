import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
	FILE_KINDS,
	FILE_MIME_SUBSTRINGS,
	FILE_MIME_TOKENS,
	fileKind,
	isFileContentType,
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
		const options = {
			match: c.match ?? "exact",
			derivedImages: c.derived_images ?? false,
		};
		assert.equal(fileKind(c.url, c.content_type, options), c.kind);
		if ("file_content_type" in c)
			assert.equal(
				isFileContentType(c.content_type, options),
				c.file_content_type,
			);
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

test("substring rules match tokens anywhere in the header", () => {
	const options = { match: "substring" };
	for (const rule of FILE_KINDS)
		for (const token of rule.content_type_substrings)
			assert.equal(
				tableKind("", `X/${token.toUpperCase()}; q=1`, options),
				rule.kind,
			);
	for (const token of FILE_MIME_SUBSTRINGS)
		assert.ok(isFileContentType(`x-${token}`, options));
	assert.equal(tableKind("", null, options), null);
	assert.equal(isFileContentType(null, options), false);
});

test("unknown match mode is refused", () => {
	assert.throws(() => tableKind("pdf", null, { match: "prefix" }), RangeError);
});
