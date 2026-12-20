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

export function mediaType(contentType?: string | null): string {
	return (contentType ?? "").split(";", 1)[0].trim().toLowerCase();
}
