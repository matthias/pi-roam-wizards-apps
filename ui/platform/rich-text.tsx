// The Markdown editor of pages and notes: a slash menu, a handle on every block, and links to other pages.

import { type RefObject, useEffect, useMemo } from "react";
import { defaultSlashCommands } from "../tiptap-editor/extensions/slash-commands.ts";
import type { RichEditorLinkClickHandler } from "../tiptap-editor/rich/editor-link-click.ts";
import { useRichEditor } from "../tiptap-editor/rich/index.tsx";
import type { LinkSearchSource } from "../tiptap-editor/rich/inline-bubble-types.ts";
import { RichEditorContent } from "../tiptap-editor/rich/rich-editor-content.tsx";
import { cn } from "../ui-core/utils.ts";
import { useTranslation } from "./i18n.ts";

export type TextEditor = NonNullable<ReturnType<typeof useRichEditor>["editor"]>;

export type RichTextProps = {
	readonly value: string;
	readonly onChange: (text: string) => void;
	readonly editable: boolean;
	readonly onLinkClick: RichEditorLinkClickHandler;
	/** What the link field searches. */
	readonly linkSources: LinkSearchSource[];
	/** Takes no more room than its text. */
	readonly compact?: boolean;
	/** Where the editor is put, for the page to move the cursor into it. */
	readonly editorRef?: RefObject<TextEditor | null>;
};

export function RichText({
	value,
	onChange,
	editable,
	onLinkClick,
	linkSources,
	compact = false,
	editorRef,
}: RichTextProps) {
	const { t } = useTranslation();
	const blockMenuLabels = useMemo(
		() => ({
			searchPlaceholder: t("editor.blockMenu.search"),
			transformInto: t("editor.blockMenu.turnInto"),
			paragraph: t("editor.blockMenu.text"),
			heading1: t("editor.blockMenu.heading1"),
			heading2: t("editor.blockMenu.heading2"),
			heading3: t("editor.blockMenu.heading3"),
			bulletList: t("editor.blockMenu.bulletList"),
			orderedList: t("editor.blockMenu.orderedList"),
			blockquote: t("editor.blockMenu.quote"),
			duplicate: t("editor.blockMenu.duplicate"),
			deleteBlock: t("editor.blockMenu.delete"),
			addBlock: t("editor.blockMenu.addBlock"),
			dragHandle: t("editor.blockMenu.dragHandle"),
		}),
		[t],
	);

	const inlineBubbleMenu = useMemo(
		() => ({
			labels: {
				link: t("editor.bubble.link"),
				unlink: t("editor.bubble.unlink"),
				applyUrl: t("editor.bubble.applyUrl"),
				urlPlaceholder: t("editor.bubble.urlPlaceholder"),
				searchPlaceholder: t("editor.bubble.searchPlaceholder"),
				noResults: t("editor.bubble.noResults"),
				bold: t("editor.bubble.bold"),
				italic: t("editor.bubble.italic"),
				underline: t("editor.bubble.underline"),
				strike: t("editor.bubble.strike"),
				code: t("editor.bubble.code"),
			},
			linkSources,
		}),
		[linkSources, t],
	);

	const slashCommands = useMemo(
		() =>
			defaultSlashCommands.map((command) => ({
				...command,
				title: t(`editor.slash.${command.id}.title`),
				description: t(`editor.slash.${command.id}.description`),
			})),
		[t],
	);

	const { editor, editorContentProps } = useRichEditor({
		autoFocus: false,
		blockMenuLabels,
		editable,
		inlineBubbleMenu: editable ? inlineBubbleMenu : false,
		markdown: value,
		onLinkClick,
		onChange: editable ? (_json, text) => onChange(text) : undefined,
		placeholder: t("editor.contentPlaceholder"),
		slashCommands: editable && slashCommands,
	});

	useEffect(() => {
		if (editorRef !== undefined) editorRef.current = editor;
	}, [editor, editorRef]);

	return (
		<div className={cn("tiptap-rich-editor flex flex-col", compact ? "[&_.tiptap]:min-h-12!" : "min-h-[18rem]")}>
			{editor ? (
				<RichEditorContent
					className="flex min-h-0 flex-1 flex-col"
					editor={editor}
					editorContentClassName={compact ? "flex-1" : "min-h-[12rem] flex-1"}
					{...editorContentProps}
				/>
			) : null}
		</div>
	);
}
