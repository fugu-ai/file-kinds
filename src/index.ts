import {
	FILE_KINDS,
	FILE_MIME_SUBSTRINGS,
	FILE_MIME_TOKENS,
	type FileKind,
	type LinkKind,
	mediaType,
} from "./rules.js";
export {
	FILE_KINDS,
	FILE_MIME_SUBSTRINGS,
	FILE_MIME_TOKENS,
	type FileKind,
	type LinkKind,
};
export { consistent } from "./consistent.js";

/** `exact` compares the normalized media type with complete types;
 * `substring` looks for the substring tokens anywhere in the lowercased header. */
export type MatchMode = "exact" | "substring";
export interface MatchOptions {
	match?: MatchMode;
}
export interface FileKindOptions extends MatchOptions {
	/** Return `derived_image` for WordPress PDF preview names. */
	derivedImages?: boolean;
}

function contentTypeOf(
	contentType: string | null | undefined,
	match: MatchMode,
): string {
	if (match === "exact") return mediaType(contentType);
	if (match === "substring") return (contentType ?? "").toLowerCase();
	throw new RangeError(`match must be "exact" or "substring", not ${match}`);
}

function matches(
	contentType: string,
	exact: readonly string[],
	substrings: readonly string[],
	match: MatchMode,
): boolean {
	if (match === "exact") return exact.includes(contentType);
	return contentType !== "" && substrings.some((t) => contentType.includes(t));
}

/** Match an extension without a dot and a MIME hint, without a generic document fallback. */
export function tableKind(
	extension: string,
	contentType?: string | null,
	{ match = "exact" }: MatchOptions = {},
): LinkKind | null {
	const ext = extension.toLowerCase();
	const mime = contentTypeOf(contentType, match);
	for (const rule of FILE_KINDS) {
		if (
			rule.extensions.includes(ext) ||
			matches(mime, rule.content_types, rule.content_type_substrings, match)
		)
			return rule.kind;
	}
	return null;
}

/** Whether a declared content type alone names a downloadable file. */
export function isFileContentType(
	contentType?: string | null,
	{ match = "exact" }: MatchOptions = {},
): boolean {
	const mime = contentTypeOf(contentType, match);
	return matches(mime, FILE_MIME_TOKENS, FILE_MIME_SUBSTRINGS, match);
}

/** Return the first matching kind, or null when no rule matches. */
export function fileKind(
	url: string,
	contentType?: string | null,
	options?: MatchOptions & { derivedImages?: false },
): LinkKind | null;
export function fileKind(
	url: string,
	contentType: string | null | undefined,
	options: FileKindOptions,
): FileKind | null;
export function fileKind(
	url: string,
	contentType?: string | null,
	{ match = "exact", derivedImages = false }: FileKindOptions = {},
): FileKind | null {
	if (derivedImages && pdfPreview(url)) return "derived_image";
	const path = url
		.split(/[?#]/, 1)[0]
		.replace(/^(?:[A-Za-z][A-Za-z0-9+.-]*:)?\/\/[^/]*/, "");
	const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
	const dot = name.lastIndexOf(".");
	const ext = dot > 0 ? name.slice(dot + 1) : "";
	const kind = tableKind(ext, contentType, { match });
	if (kind) return kind;
	return isFileContentType(contentType, { match }) ? "document" : null;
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
