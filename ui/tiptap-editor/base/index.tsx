// What every document of the editor can hold, and its Markdown.

import type { Editor, Extensions, JSONContent } from "@tiptap/core";
import Typography from "@tiptap/extension-typography";
import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";

/* ── Base extensions ── */

export function getBaseExtensions(opts?: { placeholder?: string }): Extensions {
	return [
		StarterKit.configure({
			heading: { levels: [1, 2, 3, 4] },
			codeBlock: false, // We'll use lowlight-powered code blocks in rich layer
			link: {
				openOnClick: false,
				autolink: true,
				HTMLAttributes: { class: "tiptap-link" },
			},
		}),
		Placeholder.configure({
			placeholder: opts?.placeholder ?? "Start writing…",
			showOnlyCurrent: true,
			includeChildren: true,
		}),
		// GFM tables, strikethrough, etc. Inline HTML in markdown is passed through by marked by default.
		Markdown.configure({
			markedOptions: { gfm: true },
		}),
		Typography,
	];
}

type MarkdownCapableEditor = Editor & {
	getMarkdown?: () => string;
	markdown?: { serialize: (doc: JSONContent) => string };
};

function getEditorMarkdown(editor: MarkdownCapableEditor | null | undefined) {
	if (!editor || editor.isEmpty) {
		return "";
	}

	if (typeof editor.getMarkdown === "function") {
		return editor.getMarkdown();
	}

	return editor.markdown?.serialize(editor.state.doc.toJSON()) ?? "";
}

export { getEditorMarkdown };
