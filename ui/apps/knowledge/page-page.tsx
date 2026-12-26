import { Check, Download, Plus, Trash2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { PlainRow } from "../../../kit/define.ts";
import { optionsOf } from "../../../logic/tables.ts";
import { isEditable } from "../../platform/editable.tsx";
import { useTranslation } from "../../platform/i18n.ts";
import { usePageConfig } from "../../platform/index.tsx";
import { download, told, useKeptFile, useRows } from "../../platform/lists.ts";
import { useLiveDraft } from "../../platform/live-draft.ts";
import { showsField, showsRecord, useShownRecord } from "../../platform/point.ts";
import { useQuery } from "../../platform/query.ts";
import { records, rowOf } from "../../platform/records.ts";
import { RichText, type TextEditor } from "../../platform/rich-text.tsx";
import { navigateInApp, useNavigate, useParams } from "../../platform/router.tsx";
import type { LinkSearchSource } from "../../tiptap-editor/rich/inline-bubble-types.ts";
import { Button } from "../../ui-core/components/ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../ui-core/components/ui/popover.tsx";
import { TableGrid } from "../organization/components/table-grid.tsx";
import { addressOf, HOME, move, placeAt, type Tree, takesPages, useTree } from "./data.ts";
import { Frame, useAdd } from "./frame.tsx";
import { Inside } from "./items.tsx";
import { FromSource, SourceHead } from "./source-head.tsx";

type Words = { readonly title: string; readonly text: string };
const wordsOf = (row: PlainRow): Words => ({ title: String(row.title ?? ""), text: String(row.text ?? "") });

/** One page: its title, what it is about, its text, and the pages in it. */
export function PagePage() {
	const { t } = useTranslation("knowledge");
	const { id = "" } = useParams<{ id: string }>();
	useShownRecord("page", id);
	const tree = useTree();
	const { data: row, error } = useQuery({
		queryKey: ["knowledge", "page", id],
		queryFn: ({ signal }) => rowOf("page", id, signal),
		retry: false,
	});
	const above = tree.above(id);
	const title = tree.get(id)?.title ?? "";
	const path = above.map((one) => `${one.id} ${one.title}`).join("\n");
	usePageConfig({
		// biome-ignore lint/correctness/useExhaustiveDependencies: `path` is what `above` says
		breadcrumbs: useMemo(
			() => [
				{ label: t("title"), to: HOME },
				...above.map((one) => ({ label: one.title, to: addressOf(one.id) })),
				{ label: title },
			],
			[t, path, title],
		),
	});
	return (
		<Frame at={id} parent={placeAt(id, tree)} tree={tree}>
			{row !== undefined && row.id === id ? (
				<Page key={id} row={row} tree={tree} />
			) : error ? (
				<p className="text-muted-foreground text-sm">{t("gone")}</p>
			) : null}
		</Frame>
	);
}

function Page({ row, tree }: { readonly row: PlainRow; readonly tree: Tree }) {
	const { t } = useTranslation("knowledge");
	const { id } = row;
	const navigate = useNavigate();
	const onLinkClick = useMemo(() => navigateInApp(navigate), [navigate]);
	const add = useAdd();
	const isSources = Boolean(row.source_id);
	const editable = isEditable("knowledge") && !isSources;
	const fills = tree.filledBy(id);
	const editor = useRef<TextEditor | null>(null);
	const server = useMemo(() => wordsOf(row), [row]);
	const {
		draft = server,
		change,
		saving,
	} = useLiveDraft<Words>({
		id,
		server,
		merge: (base, mine, theirs) => ({
			title: mine.title === base.title ? theirs.title : mine.title,
			text: mine.text === base.text ? theirs.text : mine.text,
		}),
		save: async (from, to) => {
			const set = {
				...(to.title === from.title || to.title.trim() === "" ? {} : { title: to.title }),
				...(to.text === from.text ? {} : { text: to.text || null }),
			};
			if (Object.keys(set).length === 0) return false;
			await records().change([{ entity: "page", id, set }]);
			return true;
		},
		read: async () => wordsOf(await rowOf("page", id)),
	});
	const items = useRef(tree.items);
	items.current = tree.items;
	const linkSources = useMemo<LinkSearchSource[]>(
		() => [
			{
				id: "knowledge",
				label: t("pages"),
				search: async (query) =>
					items.current
						.filter(({ title }) => title.toLowerCase().includes(query.trim().toLowerCase()))
						.slice(0, 20)
						.map((one) => ({ id: one.id, title: one.title, href: addressOf(one.id) })),
			},
		],
		[t],
	);
	const inside = tree.of(id);
	const original = String(row.original_title ?? "");
	const picture = useKeptFile("page", id, "original", original.includes("(image/") ? row.original : undefined);
	const remove = async () => {
		if ((await told(records().act("remove_page", id))) !== undefined)
			navigate(row.parent_id ? addressOf(String(row.parent_id)) : HOME);
	};
	// A page can't stand in itself or in what stands in it.
	const places = tree.items.filter(
		(one) =>
			one.id === row.parent_id ||
			(takesPages(one) && one.id !== id && !tree.above(one.id).some((up) => up.id === id)),
	);
	return (
		<article className="space-y-4" {...showsRecord("page", id)}>
			<div className="flex items-start gap-2">
				<input
					aria-label={t("pageTitle")}
					autoFocus={draft.title === t("untitled")}
					className="min-w-0 flex-1 bg-transparent font-heading font-semibold text-2xl tracking-tight outline-none"
					readOnly={!editable}
					onChange={(event) => {
						const title = event.target.value;
						change((now) => ({ ...now, title }));
					}}
					onFocus={(event) => {
						if (draft.title === t("untitled")) event.target.select();
					}}
					onKeyDown={(event) => {
						if (event.key !== "Enter") return;
						event.preventDefault();
						editor.current?.commands.focus("start");
					}}
					value={draft.title}
					{...showsField("title")}
				/>
				<span className="self-center text-muted-foreground text-xs">{saving ? t("saving") : ""}</span>
				{isSources || row.kind === "table" ? null : (
					<Button onClick={() => add()} size="sm" variant="outline">
						<Plus className="size-3.5" />
						{t("add.title")}
					</Button>
				)}
				<Button
					aria-label={t("remove")}
					className="size-8"
					onClick={() => void remove()}
					size="icon"
					title={inside.length > 0 ? t("removeAll") : t("remove")}
					variant="ghost"
				>
					<Trash2 className="size-4" />
				</Button>
			</div>
			<div className="flex flex-wrap items-center gap-2 text-sm">
				<label className="flex items-center gap-1 text-muted-foreground text-xs" {...showsField("parent_id")}>
					{t("in")}
					<select
						disabled={isSources}
						className="h-7 max-w-60 rounded-lg border border-input bg-background px-1.5 text-foreground"
						onChange={(event) => void move(id, event.target.value || null)}
						value={String(row.parent_id ?? "")}
					>
						<option value="">{t("top")}</option>
						{places.map((one) => (
							<option key={one.id} value={one.id}>
								{[...tree.above(one.id), one].map(({ title }) => title).join(" › ")}
							</option>
						))}
					</select>
				</label>
				<PageMarks id={id} marks={tree.get(id)?.categories ?? {}} />
				{row.original ? (
					<Button
						className="h-7 text-xs"
						onClick={() => void download("page", id, "original")}
						size="sm"
						variant="ghost"
					>
						<Download className="size-3.5" />
						{original.replace(/ \([^)]*\)$/, "")}
					</Button>
				) : null}
			</div>
			{picture ? <img alt={draft.title} className="max-h-[32rem] rounded-lg object-contain" src={picture} /> : null}
			{fills === undefined ? null : <SourceHead key={fills.id} source={fills} />}
			{isSources ? <FromSource page={row} source={tree.source(String(row.source_id))} /> : null}
			{row.kind === "table" ? (
				<TableGrid id={id} name={draft.title} of="page_id" readOnly={isSources} />
			) : isSources && draft.text === "" ? null : (
				<div {...showsField("text")}>
					<RichText
						compact={inside.length > 0}
						editable={editable}
						editorRef={editor}
						linkSources={linkSources}
						onChange={(text) => change((now) => ({ ...now, text }))}
						onLinkClick={onLinkClick}
						value={draft.text}
					/>
				</div>
			)}
			<Inside items={inside} tree={tree} />
		</article>
	);
}

/** What the page has of each category, set where it stands. */
function PageMarks({
	id,
	marks,
}: {
	readonly id: string;
	readonly marks: Readonly<Record<string, readonly string[]>>;
}) {
	const { t } = useTranslation("knowledge");
	const { rows } = useRows("category");
	const set = (category: string, values: readonly string[]) =>
		told(records().act("mark", id, { category, values: values.join("\n") || null }));
	return rows.map((category) => {
		const name = String(category.name);
		const has = marks[name] ?? [];
		return (
			<Popover key={category.id}>
				<PopoverTrigger asChild>
					<Button className="h-7 text-xs" size="sm" variant={has.length > 0 ? "secondary" : "outline"}>
						<span className="text-muted-foreground">{name}</span>
						{has.length === 0
							? null
							: category.type === "bool"
								? has.map((one) => t(one === "true" ? "yes" : "no"))
								: has.join(", ")}
						{has.length > 0 && category.unit ? ` ${category.unit}` : null}
					</Button>
				</PopoverTrigger>
				<PopoverContent align="start" className="w-56 space-y-1 p-2">
					{category.type === "choice" || category.type === "bool"
						? (category.type === "bool" ? ["true", "false"] : optionsOf(category.options)).map((option) => {
								const on = has.includes(option);
								return (
									<button
										aria-pressed={on}
										className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
										key={option}
										onClick={() =>
											void set(
												name,
												on
													? has.filter((one) => one !== option)
													: category.type === "bool"
														? [option]
														: [...has, option],
											)
										}
										type="button"
									>
										<Check className={on ? "size-4" : "invisible size-4"} />
										{category.type === "bool" ? t(option === "true" ? "yes" : "no") : option}
									</button>
								);
							})
						: null}
					{category.type === "bool" ? null : (
						<ValueField
							label={category.type === "choice" ? t("newValue") : name}
							onSave={(value) =>
								void set(
									name,
									category.type === "choice" ? [...has, value].filter(Boolean) : value ? [value] : [],
								)
							}
							start={category.type === "choice" ? "" : (has[0] ?? "")}
							type={category.type === "date" ? "date" : "text"}
						/>
					)}
				</PopoverContent>
			</Popover>
		);
	});
}

function ValueField({
	label,
	start,
	type,
	onSave,
}: {
	readonly label: string;
	readonly start: string;
	readonly type: "date" | "text";
	readonly onSave: (value: string) => void;
}) {
	const [value, setValue] = useState(start);
	const keep = () => {
		if (value.trim() === start) return;
		onSave(value.trim());
		if (start === "") setValue("");
	};
	return (
		<input
			aria-label={label}
			className="h-8 w-full rounded-lg border border-input bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-ring/40"
			onBlur={keep}
			onChange={(event) => setValue(event.target.value)}
			onKeyDown={(event) => {
				if (event.key === "Enter") event.currentTarget.blur();
			}}
			placeholder={label}
			type={type}
			value={value}
		/>
	);
}
