// The page editor: blocks with a slash menu, a handle to move them, and a menu on what is selected.

import type { Extensions, JSONContent } from "@tiptap/core";
import { useEditor } from "@tiptap/react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { getEditorMarkdown } from "../base/index.tsx";
import type { SlashCommandItem } from "../extensions/slash-commands.ts";
import type { BlockMenuLabels } from "./block-menu-labels.ts";
import { buildEditorPropsForLinkClicks, type RichEditorLinkClickHandler } from "./editor-link-click.ts";
import type { InlineBubbleMenuOptions } from "./inline-bubble-types.ts";
import { markdownToJson } from "./markdown-to-json.ts";
import type { RichEditorContentProps } from "./rich-editor-content.tsx";
import { getRichExtensions } from "./rich-extensions.ts";

/* ── Types ── */

export interface RichEditorProps {
	autoFocus?: boolean;
	/** i18n / overrides for the block ⋮ menu */
	blockMenuLabels?: Partial<BlockMenuLabels>;
	className?: string;
	content?: JSONContent | null;
	editable?: boolean;
	/** Class merged onto the ProseMirror surface (passed to `RichEditorContent`). */
	editorContentClassName?: string;
	extensions?: Extensions;
	/**
	 * Selection bubble (bold, italic, link, …). Default `true` when `editable`.
	 * Pass `false` to hide, or an object to register `linkSources` / `customItems`.
	 */
	inlineBubbleMenu?: boolean | InlineBubbleMenuOptions;
	/**
	 * Markdown source for editable documents. When set, initial content and
	 * external updates are driven by markdown (persisted round-trip). Omit when
	 * using `content` with JSON instead.
	 */
	markdown?: string;
	onChange?: (json: JSONContent, markdown: string) => void;
	/**
	 * When set, link clicks inside the document can be handled client-side (e.g. SPA
	 * `navigate`). Return true after handling to call `preventDefault` on the event.
	 */
	onLinkClick?: RichEditorLinkClickHandler;
	placeholder?: string;
	/** Notion-style + / drag handle / block menu (editable only) */
	showBlockChrome?: boolean;
	/** Slash `/` menu items, or `false` to disable. Read-only editors default to `false`. */
	slashCommands?: SlashCommandItem[] | false;
}

/* ── Hook ── */

export function useRichEditor(props: Omit<RichEditorProps, "className">) {
	const {
		content,
		markdown,
		placeholder,
		editable = true,
		onChange,
		extensions: extraExtensions,
		autoFocus,
		showBlockChrome = true,
		blockMenuLabels,
		editorContentClassName,
		slashCommands: slashCommandsProp,
		inlineBubbleMenu: inlineBubbleMenuProp,
		onLinkClick,
	} = props;

	const lastMarkdownFromEditorRef = useRef<string | undefined>(undefined);

	const slashCommands = slashCommandsProp === undefined ? (editable ? undefined : false) : slashCommandsProp;

	const inlineBubbleMenuResolved = inlineBubbleMenuProp === undefined ? !!editable : inlineBubbleMenuProp;

	const linkEditorProps = useMemo(() => buildEditorPropsForLinkClicks(onLinkClick), [onLinkClick]);

	const initialContent = markdown === undefined ? (content ?? undefined) : markdownToJson(markdown);

	const editor = useEditor({
		extensions: [...getRichExtensions({ placeholder, slashCommands }), ...(extraExtensions ?? [])],
		content: initialContent,
		editable,
		autofocus: autoFocus ? "end" : false,
		shouldRerenderOnTransaction: true,
		onUpdate: ({ editor: e }) => {
			const md = getEditorMarkdown(e);
			lastMarkdownFromEditorRef.current = md;
			if (onChange) {
				const json = e.getJSON();
				onChange(json, md);
			}
		},
		...(linkEditorProps ? { editorProps: linkEditorProps } : {}),
	});

	useEffect(() => {
		if (editor && editor.isEditable !== editable) {
			editor.setEditable(editable);
		}
	}, [editor, editable]);

	useEffect(() => {
		if (!(editor && linkEditorProps)) {
			return;
		}
		editor.setOptions({ editorProps: linkEditorProps });
	}, [editor, linkEditorProps]);

	/** What others write into the text comes in; what was typed here is in it already. */
	useEffect(() => {
		if (!editor || markdown === undefined) {
			return;
		}
		if (markdown === lastMarkdownFromEditorRef.current) {
			return;
		}
		editor.commands.setContent(markdownToJson(markdown), { emitUpdate: false });
		lastMarkdownFromEditorRef.current = markdown;
	}, [editor, markdown]);

	const getJSON = useCallback(() => editor?.getJSON(), [editor]);
	const getMarkdown = useCallback(() => getEditorMarkdown(editor), [editor]);
	const setContent = useCallback(
		(c: JSONContent) =>
			editor?.commands.setContent(c, {
				emitUpdate: false,
			}),
		[editor],
	);
	const focus = useCallback(() => editor?.commands.focus(), [editor]);

	return {
		editor,
		getJSON,
		getMarkdown,
		setContent,
		focus,
		/** Defaults captured by the hook — pass `<RichEditorContent editor={editor} {...editorContentProps} />` */
		editorContentProps: {
			showBlockChrome,
			blockMenuLabels,
			editorContentClassName,
			inlineBubbleMenu: inlineBubbleMenuResolved,
		} as Pick<
			RichEditorContentProps,
			"blockMenuLabels" | "editorContentClassName" | "inlineBubbleMenu" | "showBlockChrome"
		>,
	};
}
