import { useMemo, useRef } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { useLiveDraft } from "../../../platform/live-draft.ts";
import { showsRecord, useShownRecord } from "../../../platform/point.ts";
import { RichText, type TextEditor } from "../../../platform/rich-text.tsx";
import type { RichEditorLinkClickHandler } from "../../../tiptap-editor/rich/editor-link-click.ts";
import type { LinkSearchSource } from "../../../tiptap-editor/rich/inline-bubble-types.ts";
import { getProjectNote, type ProjectNote, type ProjectNoteInput } from "../api.ts";

type Words = { readonly title: string; readonly content: string };
const wordsOf = (note: ProjectNote | null): Words => ({
	title: note?.title ?? "",
	content: note?.content ?? "",
});

interface ProjectNotePageProps {
	autoFocusTitle?: boolean;
	editable: boolean;
	id: string;
	/** Link-field search targets (the project's other pages). */
	linkSources: LinkSearchSource[];
	/** `null`: nothing is written yet; the first words make the note. */
	note: ProjectNote | null;
	onLinkClick: RichEditorLinkClickHandler;
	onSave: (id: string, input: ProjectNoteInput) => Promise<void>;
}

/** One page of notes: a title and its text, saved as they are typed, with what others write taken in. */
export function ProjectNotePage({
	autoFocusTitle = false,
	editable,
	id,
	linkSources,
	note,
	onLinkClick,
	onSave,
}: ProjectNotePageProps) {
	const { t } = useTranslation("projects");
	useShownRecord("note", note?.id);
	const server = useMemo(() => wordsOf(note), [note]);
	const { draft = server, change } = useLiveDraft<Words>({
		id,
		server,
		merge: (base, mine, theirs) => ({
			title: mine.title === base.title ? theirs.title : mine.title,
			content: mine.content === base.content ? theirs.content : mine.content,
		}),
		save: async (from, to) => {
			const input: ProjectNoteInput = {
				...(to.title === from.title ? {} : { title: to.title || null }),
				...(to.content === from.content ? {} : { content: to.content || null }),
			};
			if (Object.keys(input).length === 0) return false;
			await onSave(id, input);
			return true;
		},
		read: async () => wordsOf(await getProjectNote(id)),
	});

	const editor = useRef<TextEditor | null>(null);

	return (
		<article className="min-w-0 space-y-3" {...(note ? showsRecord("note", note.id) : {})}>
			{editable ? (
				<input
					aria-label={t("detail.notes.titleLabel")}
					autoFocus={autoFocusTitle}
					className="w-full bg-transparent font-heading font-semibold text-2xl tracking-tight outline-none placeholder:text-muted-foreground/50"
					onChange={(e) => {
						const title = e.target.value;
						change((now) => ({ ...now, title }));
					}}
					onKeyDown={(e) => {
						if (e.key === "Enter") {
							e.preventDefault();
							editor.current?.commands.focus("start");
						}
					}}
					placeholder={t("detail.notes.untitled")}
					value={draft.title}
				/>
			) : (
				<h2 className="font-heading font-semibold text-2xl tracking-tight">
					{draft.title || t("detail.notes.untitled")}
				</h2>
			)}
			<RichText
				editable={editable}
				editorRef={editor}
				linkSources={linkSources}
				onChange={(content) => change((now) => ({ ...now, content }))}
				onLinkClick={onLinkClick}
				value={draft.content}
			/>
		</article>
	);
}
