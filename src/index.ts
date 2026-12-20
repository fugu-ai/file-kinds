import { readFileSync } from "node:fs";
export type FileKind = "stream" | "captions" | "audio" | "video" | "document";
const rules: {
	kinds: { kind: FileKind; extensions: string[]; content_types: string[] }[];
	file_content_type_tokens: string[];
} = JSON.parse(
	readFileSync(new URL("../file_kinds/rules.json", import.meta.url), "utf8"),
);

export const FILE_KINDS = Object.freeze(
	rules.kinds.map((rule) =>
		Object.freeze({
			kind: rule.kind,
			extensions: Object.freeze(rule.extensions),
			content_types: Object.freeze(rule.content_types),
		}),
	),
);
export const FILE_MIME_TOKENS = Object.freeze(rules.file_content_type_tokens);

/** Match an extension without a dot and a MIME hint, without a generic document fallback. */
export function tableKind(
	extension: string,
	contentType?: string | null,
): FileKind | null {
	const ext = extension.toLowerCase();
	const mime = (contentType ?? "").toLowerCase();
	for (const rule of FILE_KINDS) {
		if (
			rule.extensions.includes(ext) ||
			rule.content_types.some((t) => mime.includes(t))
		)
			return rule.kind;
	}
	return null;
}

/** Return the first matching kind, or null when no rule matches. */
export function fileKind(
	url: string,
	contentType?: string | null,
): FileKind | null {
	const path = url
		.split(/[?#]/, 1)[0]
		.replace(/^(?:[A-Za-z][A-Za-z0-9+.-]*:)?\/\/[^/]*/, "");
	const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
	const dot = name.lastIndexOf(".");
	const ext = dot > 0 ? name.slice(dot + 1) : "";
	const kind = tableKind(ext, contentType);
	if (kind) return kind;
	const mime = (contentType ?? "").toLowerCase();
	return FILE_MIME_TOKENS.some((t) => mime.includes(t)) ? "document" : null;
}
