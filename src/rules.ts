import { readFileSync } from "node:fs";
/** A kind from the ordered rules. */
export type LinkKind = "stream" | "captions" | "audio" | "video" | "document";
/** Every kind `fileKind` can return; `derived_image` only with `derivedImages`. */
export type FileKind = LinkKind | "derived_image";
const rules: {
	kinds: {
		kind: LinkKind;
		extensions: string[];
		content_types: string[];
		content_type_substrings: string[];
	}[];
	file_content_type_tokens: string[];
	file_content_type_substrings: string[];
} = JSON.parse(
	readFileSync(new URL("../file_kinds/rules.json", import.meta.url), "utf8"),
);

export const FILE_KINDS = Object.freeze(
	rules.kinds.map((rule) =>
		Object.freeze({
			kind: rule.kind,
			extensions: Object.freeze(rule.extensions),
			content_types: Object.freeze(rule.content_types),
			content_type_substrings: Object.freeze(rule.content_type_substrings),
		}),
	),
);
export const FILE_MIME_TOKENS = Object.freeze([
	...rules.file_content_type_tokens,
	...FILE_KINDS.flatMap((rule) => rule.content_types),
]);

export const FILE_MIME_SUBSTRINGS = Object.freeze([
	...rules.file_content_type_substrings,
]);

export function mediaType(contentType?: string | null): string {
	return (contentType ?? "").split(";", 1)[0].trim().toLowerCase();
}
