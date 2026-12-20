import { readFileSync } from "node:fs";
export type FileKind =
	"stream" | "captions" | "audio" | "video" | "document" | "derived_image";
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
export const FILE_MIME_TOKENS = Object.freeze([
	...rules.file_content_type_tokens,
	...FILE_KINDS.flatMap((rule) => rule.content_types),
]);

function mediaType(contentType?: string | null): string {
	return (contentType ?? "").split(";", 1)[0].trim().toLowerCase();
}

/** Match an extension without a dot and a MIME hint, without a generic document fallback. */
export function tableKind(
	extension: string,
	contentType?: string | null,
): FileKind | null {
	const ext = extension.toLowerCase();
	const mime = mediaType(contentType);
	for (const rule of FILE_KINDS) {
		if (rule.extensions.includes(ext) || rule.content_types.includes(mime))
			return rule.kind;
	}
	return null;
}

/** Return the first matching kind, or null when no rule matches. */
export function fileKind(
	url: string,
	contentType?: string | null,
): FileKind | null {
	if (pdfPreview(url)) return "derived_image";
	const path = url
		.split(/[?#]/, 1)[0]
		.replace(/^(?:[A-Za-z][A-Za-z0-9+.-]*:)?\/\/[^/]*/, "");
	const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
	const dot = name.lastIndexOf(".");
	const ext = dot > 0 ? name.slice(dot + 1) : "";
	const kind = tableKind(ext, contentType);
	if (kind) return kind;
	const mime = mediaType(contentType);
	return FILE_MIME_TOKENS.includes(mime) ? "document" : null;
}

/** Decode a comparison stem, then normalize and case-fold it. */
export function pdfStemKey(stem: string): string | null {
	try {
		for (let i = 0; i < 8 && stem.includes("%"); i++) {
			stem = decodeURIComponent(stem);
		}
	} catch {
		return null;
	}
	if (stem.includes("%")) return null;
	// Fold per character to avoid contextual final sigma. Cherokee folds
	// to uppercase, dotless i stays distinct and both sharp S forms expand.
	let key = "";
	for (const c of stem.normalize("NFKC")) {
		if (c === "ı") key += c;
		else if (c === "ẞ") key += "ss";
		else if (/\p{Script=Cherokee}/u.test(c)) key += c.toUpperCase();
		else key += c.toUpperCase().toLowerCase();
	}
	return key;
}

/** Recognize a WordPress PDF preview name without inferring its origin. */
export function pdfPreview(
	url: string,
): { pdf_stem: string; family: number | null } | null {
	if (/[?#%;\\\s\p{Cc}]/u.test(url)) return null;
	// URL would silently collapse dot segments before inspection.
	const path = url.replace(/^https?:\/\/[^/]+/i, "");
	if (
		!path.startsWith("/") ||
		path.includes("//") ||
		path.split("/").some((s) => s === "." || s === "..")
	)
		return null;
	if (!/\/(?:wp-content|app)\/uploads\//i.test(path)) return null;
	const match =
		/^(.+)-pdf(?:-(0|[1-9][0-9]*))?(?:-[0-9]+x[0-9]+)?\.(?:jpe?g|webp)$/i.exec(
			path.slice(path.lastIndexOf("/") + 1),
		);
	if (!match) return null;
	const family = match[2] ? Number(match[2]) : null;
	if (match[2] && (match[2].length > 16 || !Number.isSafeInteger(family)))
		return null;
	const pdf_stem = pdfStemKey(match[1]);
	return pdf_stem === null ? null : { pdf_stem, family };
}
