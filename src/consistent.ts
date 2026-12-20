import { readFileSync } from "node:fs";
import { FILE_KINDS, mediaType } from "./rules.js";

const formats: Record<
	string,
	{ extensions: string[]; types: string[]; prefixes?: string[] }
> = JSON.parse(
	readFileSync(
		new URL("../file_kinds/signatures.json", import.meta.url),
		"utf8",
	),
);
const extensions = new Map<string, string>();
const types = new Map<string, string>();
const prefixes = new Map<Buffer, string>();
for (const row of FILE_KINDS) {
	for (const ext of row.extensions) extensions.set(ext, row.kind);
	for (const mime of row.content_types) types.set(mime, row.kind);
}
for (const [kind, spec] of Object.entries(formats)) {
	for (const ext of spec.extensions) extensions.set(ext, kind);
	for (const mime of spec.types) types.set(mime, kind);
	for (const hex of spec.prefixes ?? [])
		prefixes.set(Buffer.from(hex, "hex"), kind);
}

const containers = ["pdf", "zip", "ole2", "rtf"];
const images = ["png", "jpeg", "gif", "webp"];
const unverified = ["csv", "tsv", "captions", "audio", "video", "stream"];
const groups = new Map([
	["document", [...containers, "xml", "csv", "tsv"]],
	["derived_image", images],
	["image", images],
]);
const documentTag =
	/^<(?:!doctype\s+html|html|head|body|form|input|script|iframe|noscript|meta|style)[\s>/]/;
const fragmentTag =
	/^<(?:title|link|frameset|button|div|span|p|a|table|h[1-6]|center|br|img)[\s>/]/;

function extension(name: string): string | undefined {
	const dot = name.lastIndexOf(".");
	return dot < 0 ? undefined : extensions.get(name.slice(dot + 1));
}

/** Collect all path, query filename and query media hints without parsing hosts. */
function promisesFor(input: string): string[] {
	const value = input.trim().toLowerCase();
	if (groups.has(value) || unverified.includes(value)) return [value];
	const direct =
		extensions.get(value.replace(/^\./, "")) ?? types.get(mediaType(value));
	if (direct) return [direct];

	const url = value.split("#", 1)[0].replaceAll("&amp;", "&");
	const at = url.indexOf("?");
	const path = (at < 0 ? url : url.slice(0, at)).replace(
		/^(?:[a-z][a-z0-9+.-]*:)?\/\/[^/]*/,
		"",
	);
	const matches: string[] = [];
	// A semicolon can be both part of the name and a matrix parameter boundary.
	for (const part of path.slice(path.lastIndexOf("/") + 1).split(";")) {
		const kind = extension(part);
		if (kind) matches.push(kind);
	}
	if (at >= 0) {
		for (const [key, raw] of new URLSearchParams(url.slice(at + 1))) {
			if (["name", "filename", "file"].includes(key)) {
				const name = raw.toLowerCase().split("?", 1)[0];
				const kind = extension(name.slice(name.lastIndexOf("/") + 1));
				if (kind) matches.push(kind);
			} else if (["mime", "content-type", "content_type"].includes(key)) {
				const kind = types.get(mediaType(raw));
				if (kind) matches.push(kind);
			}
		}
	}
	return matches;
}

/** Count delimiters outside quoted fields on the first two nonblank lines. */
function table(text: string): string | undefined {
	if (text.includes("\0")) return;
	const rows: string[] = [];
	for (const line of text.split(/\r\n?|\n/)) {
		if (!line.trim()) continue;
		const parts = line.split('"');
		if (parts.length % 2 === 0) return;
		rows.push(parts.filter((_, index) => index % 2 === 0).join(""));
		if (rows.length === 2) break;
	}
	if (rows.length === 1) {
		const cell = /<\/[a-zA-Z0-9]+> *([,\t])/.exec(rows[0]);
		if (cell) return cell[1] === "," ? "csv" : "tsv";
	}
	if (rows.length === 2) {
		for (const [sep, kind] of [
			["\t", "tsv"],
			[",", "csv"],
		]) {
			const fields = rows[0].split(sep).length;
			if (fields > 1 && fields === rows[1].split(sep).length) return kind;
		}
	}
}

function observe(head: Buffer): string {
	for (const [prefix, kind] of prefixes) {
		if (head.subarray(0, prefix.length).equals(prefix)) return kind;
	}
	if (
		head.toString("latin1", 0, 4) === "RIFF" &&
		head.toString("latin1", 8, 12) === "WEBP"
	)
		return "webp";

	const bom = head.toString("hex", 0, 2);
	let text: string;
	if (bom === "fffe" || bom === "feff") {
		// Some writers prefix ordinary ASCII bytes with a UTF-16 mark.
		text = head.subarray(2, 6).includes(0)
			? new TextDecoder(bom === "fffe" ? "utf-16le" : "utf-16be").decode(head)
			: head.toString("utf8", 2);
	} else text = new TextDecoder().decode(head);
	let start = text.trimStart().toLowerCase();
	let xml = false;
	while (true) {
		const preamble = /^(?:<!--.*?-->|<\?xml[^>]*\?>)/s.exec(start);
		if (!preamble) break;
		xml ||= start.startsWith("<?xml");
		start = start.slice(preamble[0].length).trimStart();
	}
	if (documentTag.test(start)) return "html";
	if (!fragmentTag.test(start) && head.subarray(0, 1024).includes("%PDF-"))
		return "pdf";
	if (xml) return "xml";
	const tabular = table(text);
	if (tabular) return tabular;
	if (fragmentTag.test(start)) return "html";
	if (/^<[a-z_:][\w.:-]*[\s>/]/.test(start)) return "xml";
	return "unknown";
}

interface Result {
	ok: boolean;
	observed_kind: string;
	reason: string;
}

/** Check a format, filename or URL against up to 4096 bytes of a response. */
export function consistent(
	promisedKind: string,
	firstBytes: Uint8Array,
	contentType?: string | null,
	mode: "compatible" | "strict" = "compatible",
	finalUrl?: string | null,
): Result {
	if (mode !== "compatible" && mode !== "strict")
		throw new RangeError("mode must be compatible or strict");
	const head = Buffer.from(firstBytes.subarray(0, 4096));
	const seen = observe(head);
	const promises = new Set([
		...promisesFor(promisedKind),
		...promisesFor(finalUrl ?? ""),
	]);
	const hint = types.get(mediaType(contentType));
	const expected = promises.size || !hint ? promises : new Set([hint]);
	const result = (ok: boolean, reason: string) => ({
		ok,
		observed_kind: seen,
		reason,
	});

	if (!head.length) return result(false, "empty");
	if (expected.size === 1 && expected.has(seen)) return result(true, "match");
	if (seen === "html") {
		if (
			mode === "compatible" &&
			expected.has("xml") &&
			[...expected].every((k) => k === "xml" || k === "html")
		) {
			return result(true, "compatible_page");
		}
		return result(false, "html_page");
	}
	if (mode === "strict") return result(false, "mismatch");
	if (
		expected.has(seen) ||
		[...expected].some((k) => groups.get(k)?.includes(seen))
	)
		return result(true, "match");
	if (containers.includes(seen) && containers.some((k) => expected.has(k)))
		return result(true, "compatible_container");
	// Media and text can lack a signature. A response header alone can be wrong.
	if (!promises.size || unverified.some((k) => promises.has(k)))
		return result(true, "unverified");
	return result(false, "mismatch");
}
