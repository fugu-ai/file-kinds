import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { consistent } from "file-kinds";
const cases = JSON.parse(
	readFileSync(new URL("./responses.json", import.meta.url), "utf8"),
);
const pass = ["match", "compatible_container", "compatible_page", "unverified"];
for (const c of cases) {
	test(`check ${c.kind} for ${c.observed}`, () => {
		const bytes = new Uint8Array(
			"hex" in c ? Buffer.from(c.hex, "hex") : Buffer.from(c.text),
		);
		for (const mode of ["compatible", "strict"]) {
			const reason = c[mode] ?? c.reason;
			assert.deepEqual(consistent(c.kind, bytes, c.type, mode, c.final), {
				ok: pass.includes(reason),
				observed_kind: c.observed,
				reason,
			});
		}
	});
}
test("mode and window", () => {
	assert.ok(consistent("pdf", Buffer.from("PK\x03\x04")).ok);
	assert.throws(
		() => consistent("pdf", Buffer.from("PK\x03\x04"), undefined, "lenient"),
		RangeError,
	);
	assert.ok(consistent("pdf", Buffer.from(`${" ".repeat(1019)}%PDF-`)).ok);
	assert.ok(!consistent("pdf", Buffer.from(`${" ".repeat(1020)}%PDF-`)).ok);
	assert.equal(
		consistent("pdf", Buffer.from(`${" ".repeat(4096)}<html>`)).observed_kind,
		"unknown",
	);
});
