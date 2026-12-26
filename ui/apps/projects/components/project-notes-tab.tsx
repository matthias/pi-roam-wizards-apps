import { FileText, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "../../../platform/i18n.ts";
import { showsRecord } from "../../../platform/point.ts";
import { navigateInApp, useLocation, useNavigate, useSearchParams } from "../../../platform/router.tsx";
import type { RichEditorLinkClickHandler } from "../../../tiptap-editor/rich/editor-link-click.ts";
import type { LinkSearchSource } from "../../../tiptap-editor/rich/inline-bubble-types.ts";
import { DocSidebarLayout } from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar.tsx";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "../../../ui-core/components/ui/alert-dialog.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../../../ui-core/components/ui/dropdown-menu.tsx";
import { Skeleton } from "../../../ui-core/components/ui/skeleton.tsx";
import { cn } from "../../../ui-core/utils.ts";
import type { ProjectNote, ProjectNoteInput } from "../api.ts";
import { PROJECT_NOTES_SIDEBAR_KEY } from "../lib/project-settings-sidebar.ts";
import {
	useCreateProjectNoteMutation,
	useDeleteProjectNoteMutation,
	useProjectNotesQuery,
	useUpdateProjectNoteMutation,
} from "../project-notes-queries.ts";
import { ProjectNotePage } from "./project-note-page.tsx";

/** Search param holding the open page; absent = the first page. */
const NOTE_PARAM = "note";

interface ProjectNotesTabProps {
	/** Row width and padding, as the page gives its other tabs. */
	className?: string;
	editable: boolean;
	projectId: string;
}

/**
 * The Notes tab: the open page, with the project's pages in its doc sidebar
 * (open/closable like the overview's settings sidebar).
 */
export function ProjectNotesTab({ className, editable, projectId }: ProjectNotesTabProps) {
	const { t } = useTranslation("projects");
	const notesQuery = useProjectNotesQuery(projectId);
	const notes = notesQuery.data ?? [];
	const createMutation = useCreateProjectNoteMutation(projectId);
	const updateMutation = useUpdateProjectNoteMutation(projectId);
	const deleteMutation = useDeleteProjectNoteMutation(projectId);

	const [searchParams, setSearchParams] = useSearchParams();
	const { pathname } = useLocation();
	const navigate = useNavigate();
	const onLinkClick = useMemo(() => navigateInApp(navigate), [navigate]);

	// Wiki-style links: the link field searches this project's pages by title.
	const notesRef = useRef(notes);
	notesRef.current = notes;
	const linkSources = useMemo<LinkSearchSource[]>(
		() => [
			{
				id: "project-notes",
				label: t("detail.notes.pages"),
				search: (query) => {
					const q = query.trim().toLowerCase();
					return Promise.resolve(
						notesRef.current
							.filter((n) => (n.title ?? "").toLowerCase().includes(q))
							.map((n) => ({
								id: n.id,
								title: n.title ?? "",
								href: `${pathname}?tab=notes&${NOTE_PARAM}=${n.id}`,
							})),
					);
				},
			},
		],
		[pathname, t],
	);
	const activeNote = notes.find((n) => n.id === searchParams.get(NOTE_PARAM)) ?? notes[0] ?? null;

	const selectNote = useCallback(
		(noteId: string | null) =>
			setSearchParams(
				(prev) => {
					const next = new URLSearchParams(prev);
					if (noteId) {
						next.set(NOTE_PARAM, noteId);
					} else {
						next.delete(NOTE_PARAM);
					}
					return next;
				},
				{ replace: true },
			),
		[setSearchParams],
	);

	// With no pages yet the tab opens an empty one; what is first typed into it makes the note, under this id.
	const [draftId, setDraftId] = useState(() => crypto.randomUUID());
	const [focusTitleOf, setFocusTitleOf] = useState<string | null>(null);
	const [noteToDelete, setNoteToDelete] = useState<ProjectNote | null>(null);

	const save = async (id: string, input: ProjectNoteInput) => {
		if (notesRef.current.some((note) => note.id === id)) {
			await updateMutation.mutateAsync({ id, input });
		} else {
			await createMutation.mutateAsync({ id, input });
			selectNote(id);
		}
	};

	const addPage = () => {
		const id = crypto.randomUUID();
		createMutation.mutate(
			{ id, input: {} },
			{
				onError: (error) => toast.error(error.message),
				onSuccess: () => {
					setFocusTitleOf(id);
					selectNote(id);
				},
			},
		);
	};

	const confirmDelete = () => {
		const target = noteToDelete;
		setNoteToDelete(null);
		if (!target) {
			return;
		}
		if (target.id === activeNote?.id) {
			const index = notes.findIndex((n) => n.id === target.id);
			const neighbour = notes[index + 1] ?? notes[index - 1] ?? null;
			selectNote(neighbour?.id ?? null);
		}
		if (target.id === draftId) {
			setDraftId(crypto.randomUUID());
		}
		deleteMutation.mutate(target.id, {
			onError: (error) => toast.error(error.message),
		});
	};

	const pageList = notesQuery.isPending ? (
		<div className="wizards-late space-y-2">
			<Skeleton className="h-6 w-full" />
			<Skeleton className="h-6 w-2/3" />
		</div>
	) : (
		<nav aria-label={t("detail.notes.pages")} className="flex flex-col gap-0.5">
			{notes.map((note) => (
				<div
					className={cn(
						"group/note flex items-center rounded-md text-sm transition-colors hover:bg-muted/60",
						note.id === activeNote?.id && "bg-muted font-medium",
					)}
					key={note.id}
					{...showsRecord("note", note.id)}
				>
					<button
						className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left"
						onClick={() => selectNote(note.id)}
						type="button"
					>
						<FileText className="size-3.5 shrink-0 text-muted-foreground" />
						<span className={cn("truncate", !note.title && "text-muted-foreground")}>
							{note.title || t("detail.notes.untitled")}
						</span>
					</button>
					{editable ? (
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									aria-label={t("detail.notes.pageActions")}
									className="mr-1 size-6 opacity-0 group-hover/note:opacity-100 data-[state=open]:opacity-100"
									size="icon"
									variant="ghost"
								>
									<MoreHorizontal className="size-3.5" />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								<DropdownMenuItem className="text-destructive" onClick={() => setNoteToDelete(note)}>
									<Trash2 className="mr-2 size-4" />
									{t("detail.notes.deletePage")}
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					) : null}
				</div>
			))}
			{editable ? (
				<button
					className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-muted-foreground text-sm transition-colors hover:bg-muted/60 hover:text-foreground disabled:opacity-50"
					disabled={createMutation.isPending}
					onClick={addPage}
					type="button"
				>
					<Plus className="size-3.5" />
					{t("detail.notes.newPage")}
				</button>
			) : null}
			{notes.length === 0 && !editable ? (
				<p className="px-2 text-muted-foreground text-sm">{t("detail.notes.empty")}</p>
			) : null}
		</nav>
	);

	let body: ReactNode = null;
	if (notesQuery.isPending) {
		body = (
			<div className="wizards-late space-y-3">
				<Skeleton className="h-8 w-1/3" />
				<Skeleton className="h-40 w-full" />
			</div>
		);
	} else if (editable || activeNote) {
		body = (
			<ProjectNotePage
				autoFocusTitle={activeNote !== null && activeNote.id === focusTitleOf}
				editable={editable}
				id={activeNote?.id ?? draftId}
				key={activeNote?.id ?? draftId}
				linkSources={linkSources}
				note={activeNote}
				onLinkClick={onLinkClick}
				onSave={save}
			/>
		);
	} else {
		body = <p className="text-muted-foreground text-sm">{t("detail.notes.empty")}</p>;
	}

	return (
		<>
			<DocSidebarLayout
				className={className}
				inlineMinWidth={1100}
				resizable
				sidebar={pageList}
				sidebarLabel={t("detail.notes.pages")}
				storageKey={PROJECT_NOTES_SIDEBAR_KEY}
			>
				<div className="mt-4 max-w-3xl">{body}</div>
			</DocSidebarLayout>

			<AlertDialog onOpenChange={(open) => !open && setNoteToDelete(null)} open={noteToDelete !== null}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{t("detail.notes.deleteTitle", {
								title: noteToDelete?.title || t("detail.notes.untitled"),
							})}
						</AlertDialogTitle>
						<AlertDialogDescription>{t("detail.notes.deleteDescription")}</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
							onClick={confirmDelete}
						>
							{t("detail.notes.deletePage")}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}
