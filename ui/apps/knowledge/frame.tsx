// Knowledge around one of its pages: the menu with folders and categories on the left, what can be added, the search,
// and files dropped anywhere.

import { ChevronRight, CircleHelp, Home, Loader2, Plus, Search } from "lucide-react";
import { createContext, type DragEvent, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { Editable, isEditable } from "../../platform/editable.tsx";
import { useTranslation } from "../../platform/i18n.ts";
import { showsRecord } from "../../platform/point.ts";
import { Link, useNavigate } from "../../platform/router.tsx";
import { Button } from "../../ui-core/components/ui/button.tsx";
import { cn } from "../../ui-core/utils.ts";
import { AddDialog, type Way } from "./add-dialog.tsx";
import { CategoryTree } from "./category-tree.tsx";
import { addressOf, HOME, type Item, iconOf, move, type Tree, takesPages } from "./data.ts";
import { Palette } from "./palette.tsx";
import { type Brought, broughtByDrop, useUpload } from "./upload.ts";

const PAGE = "application/x-wizards-page";
const holds = (event: DragEvent, type: string) => event.dataTransfer.types.includes(type);
type OnFiles = (files: Promise<Brought[]>, parent: string | null) => void;

const Add = createContext<(way?: Way) => void>(() => {});
/** Opens "Add" for the folder the page is about. */
export const useAdd = () => useContext(Add);

/** What takes pages from the tree and files from outside. */
function useDrop(parent: string | null, onFiles: OnFiles, takes = true) {
	const [over, setOver] = useState(false);
	return {
		over,
		on: {
			onDragOver: (event: DragEvent) => {
				if (!takes || !isEditable("knowledge") || !(holds(event, PAGE) || holds(event, "Files"))) return;
				event.preventDefault();
				event.stopPropagation();
				setOver(true);
			},
			onDragLeave: () => setOver(false),
			onDrop: (event: DragEvent) => {
				if (!takes || !isEditable("knowledge")) return;
				setOver(false);
				const page = event.dataTransfer.getData(PAGE);
				if (page === "" && event.dataTransfer.items.length === 0) return;
				event.preventDefault();
				event.stopPropagation();
				if (page === "") onFiles(broughtByDrop(event.dataTransfer), parent);
				else if (page !== parent) void move(page, parent);
			},
		},
	};
}

function Branch({
	item,
	tree,
	at,
	depth,
	onFiles,
}: {
	readonly item: Item;
	readonly tree: Tree;
	readonly at: string | undefined;
	readonly depth: number;
	readonly onFiles: OnFiles;
}) {
	const { t } = useTranslation("knowledge");
	const inside = tree.of(item.id);
	const holdsPage = at === item.id || (at !== undefined && tree.above(at).some(({ id }) => id === item.id));
	const [open, setOpen] = useState(holdsPage);
	useEffect(() => {
		if (holdsPage) setOpen(true);
	}, [holdsPage]);
	const drop = useDrop(item.id, onFiles, takesPages(item));
	const Icon = iconOf(item, tree);
	const source = tree.filledBy(item.id);
	return (
		<li>
			<div
				className={cn(
					"flex h-8 items-center gap-1 rounded-md pr-2 text-sm transition-colors",
					item.id === at ? "bg-muted font-medium" : "hover:bg-muted/60",
					drop.over && "ring-2 ring-ring",
				)}
				style={{ paddingLeft: depth * 14 }}
				{...drop.on}
				{...showsRecord("page", item.id)}
			>
				<button
					aria-expanded={open}
					aria-label={open ? t("close") : t("open")}
					className={cn(
						"grid size-6 shrink-0 place-items-center text-muted-foreground",
						!inside.length && "invisible",
					)}
					onClick={() => setOpen(!open)}
					type="button"
				>
					<ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} />
				</button>
				<Link
					className="flex min-w-0 flex-1 items-center gap-2"
					// What a source wrote stays where the source has it.
					draggable={item.source === null}
					onDragStart={(event) => event.dataTransfer.setData(PAGE, item.id)}
					to={addressOf(item.id)}
				>
					<Icon className="size-4 shrink-0 text-muted-foreground" />
					<span className="truncate">{item.title}</span>
				</Link>
				{source?.problem ? (
					<span className="size-1.5 shrink-0 rounded-full bg-destructive" title={String(source.problem)} />
				) : null}
			</div>
			{open && inside.length > 0 ? (
				<ul>
					{inside.map((one) => (
						<Branch at={at} depth={depth + 1} item={one} key={one.id} onFiles={onFiles} tree={tree} />
					))}
				</ul>
			) : null}
		</li>
	);
}

/** `at`: the page's id, `home`, `questions` or `categories`. */
export function Frame({
	tree,
	at,
	parent = null,
	category,
	children,
}: {
	readonly tree: Tree;
	readonly at: string | undefined;
	/** Where what is added goes. */
	readonly parent?: string | null;
	/** The category shown, and its value. */
	readonly category?: { readonly id: string; readonly value: string | null };
	readonly children: ReactNode;
}) {
	const { t } = useTranslation("knowledge");
	const navigate = useNavigate();
	const upload = useUpload();
	const [adding, setAdding] = useState<Way>();
	const [searching, setSearching] = useState(false);
	const editable = isEditable("knowledge");
	const add = useMemo(
		() =>
			(way: Way = "start") =>
				setAdding(way),
		[],
	);
	const onFiles: OnFiles = async (files, into) => {
		const page = await upload.take(files, into);
		if (page !== undefined && (await files).length === 1) navigate(addressOf(page));
	};
	const drop = useDrop(parent, onFiles);
	const top = useDrop(null, onFiles);
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement;
			const isTyping = target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
			if (event.key !== "/" || isTyping || event.metaKey || event.ctrlKey || event.altKey) return;
			event.preventDefault();
			setSearching(true);
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, []);
	const inCategories = at === "categories";
	const tab = (to: string, label: string, current: boolean) => (
		<Link
			aria-current={current ? "page" : undefined}
			className={cn(
				"flex-1 rounded-full px-2 py-1 text-center text-sm transition-colors",
				current ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
			)}
			to={to}
		>
			{label}
		</Link>
	);
	const link = (to: string, name: string, label: string, Icon: typeof Home) => (
		<Link
			className={cn(
				"flex h-8 items-center gap-2 rounded-md px-1 text-sm transition-colors",
				at === name ? "bg-muted font-medium" : "hover:bg-muted/60",
			)}
			to={to}
		>
			<Icon className="ml-6 size-4 text-muted-foreground" />
			{label}
		</Link>
	);
	const bar = (
		<div className="flex gap-1.5">
			<button
				className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg border border-input bg-background px-2 text-muted-foreground text-sm transition-colors hover:border-ring"
				onClick={() => setSearching(true)}
				type="button"
			>
				<Search className="size-4 shrink-0" />
				<span className="flex-1 truncate text-left">{t("search")}</span>
				<kbd className="rounded border px-1 font-sans text-[0.6875rem] leading-4 max-md:hidden">/</kbd>
			</button>
			{editable ? (
				<Button
					aria-label={t("add.title")}
					className="size-8"
					onClick={() => add()}
					size="icon"
					title={t("add.title")}
				>
					<Plus className="size-4" />
				</Button>
			) : null}
		</div>
	);
	return (
		<Add value={add}>
			<Editable app="knowledge">
				<div className="flex min-h-0 w-full flex-1">
					<nav className="flex w-64 shrink-0 flex-col gap-3 overflow-y-auto border-border-soft border-r pt-1 pr-3 pb-3 max-md:hidden">
						{bar}
						<div className="flex shrink-0 gap-0.5 rounded-full bg-(--track) p-0.5 ring-1 ring-(--ui-edge)">
							{tab(HOME, t("tabs.folders"), !inCategories)}
							{tab(`${HOME}/categories`, t("tabs.categories"), inCategories)}
						</div>
						{inCategories ? (
							<CategoryTree at={category} tree={tree} />
						) : (
							<div className={cn("min-h-24 flex-1 rounded-md", top.over && "ring-2 ring-ring")} {...top.on}>
								{link(HOME, "home", t("home"), Home)}
								{link(`${HOME}/questions`, "questions", t("questions.title"), CircleHelp)}
								<ul>
									{tree.of(null).map((item) => (
										<Branch at={at} depth={0} item={item} key={item.id} onFiles={onFiles} tree={tree} />
									))}
								</ul>
							</div>
						)}
					</nav>
					<div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto" {...drop.on}>
						{upload.left > 0 ? (
							<div className="sticky top-3 z-10 mx-auto flex h-0 items-start">
								<div className="ui-card-elevated flex items-center gap-2 px-3 py-1.5 text-sm" role="status">
									<Loader2 className="size-4 animate-spin" />
									{t("reading", { count: upload.left })}
								</div>
							</div>
						) : null}
						{drop.over ? (
							<div className="pointer-events-none absolute inset-2 z-10 rounded-lg border-2 border-ring border-dashed" />
						) : null}
						<div className="w-full max-w-4xl space-y-8 pt-1 pb-16 md:pl-6">
							<div className="space-y-2 md:hidden">
								{bar}
								<div className="flex gap-0.5 rounded-full bg-(--track) p-0.5 ring-1 ring-(--ui-edge)">
									{tab(HOME, t("tabs.folders"), at !== "questions" && !inCategories)}
									{tab(`${HOME}/questions`, t("questions.title"), at === "questions")}
									{tab(`${HOME}/categories`, t("tabs.categories"), inCategories)}
								</div>
							</div>
							{children}
						</div>
					</div>
				</div>
				{adding === undefined ? null : (
					<AddDialog onClose={() => setAdding(undefined)} parent={parent} start={adding} tree={tree} />
				)}
				{searching ? <Palette onClose={() => setSearching(false)} tree={tree} /> : null}
			</Editable>
		</Add>
	);
}
