// The categories: all of them, one with the pages that have something of it, and one of its values.

import { Settings2, Trash2 } from "lucide-react";
import { useMemo } from "react";
import type { PlainRow } from "../../../kit/define.ts";
import { type Range, rangesOf } from "../../../logic/ranges.ts";
import { useTranslation } from "../../platform/i18n.ts";
import { usePageConfig } from "../../platform/index.tsx";
import { told, useAdding, useRows } from "../../platform/lists.ts";
import { LiveText, TITLE_IN_PLACE } from "../../platform/live-text.tsx";
import { showsField, showsRecord, useShownRecord } from "../../platform/point.ts";
import { records } from "../../platform/records.ts";
import { Link, useNavigate, useParams, useSearchParams } from "../../platform/router.tsx";
import { Button } from "../../ui-core/components/ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../ui-core/components/ui/popover.tsx";
import { categoryIcon, itemsOf, valuesOf } from "./category-tree.tsx";
import { categoryAddress, HOME, type Item, type Tree, useTree } from "./data.ts";
import { Frame } from "./frame.tsx";
import { ItemRows } from "./items.tsx";

const TYPES = ["choice", "text", "number", "date", "bool"] as const;
const CARDS = "grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3";
const CARD = "ui-card-elevated flex min-w-0 items-center gap-3 p-4 transition-colors hover:border-ring";

export function CategoriesPage() {
	const { t } = useTranslation("knowledge");
	const { id } = useParams<{ id: string }>();
	const [search] = useSearchParams();
	const value = search.get("value");
	const tree = useTree();
	const { rows, isLoading } = useRows("category");
	const category = rows.find((row) => row.id === id);
	const name = category === undefined ? undefined : String(category.name);
	usePageConfig({
		breadcrumbs: useMemo(
			() => [
				{ label: t("title"), to: HOME },
				{ label: t("categories.title"), to: `${HOME}/categories` },
				...(id === undefined || name === undefined ? [] : [{ label: name, to: categoryAddress(id) }]),
				...(value === null ? [] : [{ label: value }]),
			],
			[t, id, name, value],
		),
	});
	return (
		<Frame at="categories" category={id === undefined ? undefined : { id, value }} tree={tree}>
			{id === undefined ? (
				<All rows={rows} tree={tree} />
			) : category === undefined ? (
				isLoading ? null : (
					<p className="text-muted-foreground text-sm">{t("categories.gone")}</p>
				)
			) : value === null ? (
				<One category={category} key={id} tree={tree} />
			) : (
				<Value category={category} tree={tree} value={value} />
			)}
		</Frame>
	);
}

function All({ rows, tree }: { readonly rows: readonly PlainRow[]; readonly tree: Tree }) {
	const { t } = useTranslation("knowledge");
	return (
		<section className="space-y-3">
			<h2 className="font-heading font-semibold text-lg tracking-tight">{t("categories.title")}</h2>
			<p className="max-w-2xl text-muted-foreground text-sm">{t("categories.hint")}</p>
			<div className={CARDS}>
				{rows.map((category) => {
					const Icon = categoryIcon(category);
					return (
						<Link
							className={CARD}
							key={category.id}
							to={categoryAddress(category.id)}
							{...showsRecord("category", category.id)}
						>
							<Icon className="size-4.5 shrink-0 text-muted-foreground" />
							<span className="min-w-0">
								<span className="block truncate font-medium text-sm">{String(category.name)}</span>
								<span className="block text-muted-foreground text-xs">
									{t("inside", { count: itemsOf(category, tree).length })}
								</span>
							</span>
						</Link>
					);
				})}
			</div>
		</section>
	);
}

function One({ category, tree }: { readonly category: PlainRow; readonly tree: Tree }) {
	const { t } = useTranslation("knowledge");
	const { id } = category;
	useShownRecord("category", id);
	const items = itemsOf(category, tree);
	return (
		<div className="space-y-5" {...showsRecord("category", id)}>
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0">
					<LiveText
						autoFocus={category.name === t("categories.new")}
						className={`font-heading font-semibold text-2xl tracking-tight ${TITLE_IN_PLACE}`}
						entity="category"
						field="name"
						fits={(text) => text.trim() !== ""}
						id={id}
						label={t("categories.name")}
						value={String(category.name)}
					/>
					<p className="text-muted-foreground text-sm">
						{[t(`categories.types.${category.type}`), category.unit, t("inside", { count: items.length })]
							.filter(Boolean)
							.join(" · ")}
					</p>
				</div>
				<Settings category={category} />
			</div>
			{category.type === "choice" ? (
				<div className={CARDS}>
					{valuesOf(category, tree).map((one) => (
						<Link className={CARD} key={one.value} to={categoryAddress(id, one.value)}>
							<span className="min-w-0">
								<span className="block truncate font-medium text-sm">{one.value}</span>
								<span className="block text-muted-foreground text-xs">
									{t("inside", { count: one.items.length })}
								</span>
							</span>
						</Link>
					))}
				</div>
			) : (
				<Groups category={category} items={items} tree={tree} />
			)}
			{items.length === 0 ? <p className="text-muted-foreground text-sm">{t("categories.unused")}</p> : null}
		</div>
	);
}

/** The type of a category, its values or its unit. */
function Settings({ category }: { readonly category: PlainRow }) {
	const { t } = useTranslation("knowledge");
	const navigate = useNavigate();
	const { set } = useAdding("category");
	const { id } = category;
	return (
		<Popover>
			<PopoverTrigger asChild>
				<Button size="sm" variant="outline">
					<Settings2 className="size-3.5" />
					{t("categories.edit")}
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-72 space-y-3 p-3" {...showsRecord("category", id)}>
				<div className="flex flex-wrap gap-1" {...showsField("type")}>
					{TYPES.map((type) => (
						<Button
							aria-pressed={type === category.type}
							key={type}
							onClick={() => void set(id, { type })}
							size="sm"
							variant={type === category.type ? "default" : "outline"}
						>
							{t(`categories.types.${type}`)}
						</Button>
					))}
				</div>
				{category.type === "choice" || category.type === "number" ? (
					<LiveText
						className="text-sm"
						entity="category"
						field={category.type === "choice" ? "options" : "unit"}
						id={id}
						label={t(category.type === "choice" ? "categories.options" : "categories.unit")}
						long={category.type === "choice"}
						value={String((category.type === "choice" ? category.options : category.unit) ?? "")}
					/>
				) : null}
				<Button
					className="w-full text-destructive"
					onClick={async () => {
						if ((await told(records().act("remove_category", id))) !== undefined) navigate(`${HOME}/categories`);
					}}
					size="sm"
					variant="ghost"
				>
					<Trash2 className="size-3.5" />
					{t("categories.remove")}
				</Button>
			</PopoverContent>
		</Popover>
	);
}

/** Days by month, the newest first; numbers in ranges; anything else by its value. */
function Groups({
	category,
	items,
	tree,
}: {
	readonly category: PlainRow;
	readonly items: readonly Item[];
	readonly tree: Tree;
}) {
	const { t, i18n } = useTranslation("knowledge");
	const groups = useMemo(() => {
		const valueOf = (item: Item) => item.categories[String(category.name)]?.[0] ?? "";
		const compact = new Intl.NumberFormat(i18n.language, { notation: "compact", maximumFractionDigits: 1 });
		const unit = category.unit ? ` ${category.unit}` : "";
		const ranges: readonly Range[] =
			category.type === "number" ? rangesOf(items.map((item) => Number(valueOf(item)))) : [];
		const labelOf = (value: string) => {
			if (category.type === "bool") return t(value === "true" ? "yes" : "no");
			if (category.type === "date")
				return new Date(`${value.slice(0, 7)}-01T00:00:00`).toLocaleDateString(i18n.language, {
					month: "long",
					year: "numeric",
				});
			if (category.type !== "number") return value;
			const range = ranges.find(({ from, to }) => Number(value) >= from && Number(value) < to);
			return range === undefined
				? `${Number(value).toLocaleString(i18n.language)}${unit}`
				: `${compact.format(range.from)} – ${compact.format(range.to)}${unit}`;
		};
		const sorted = items.toSorted((a, b) =>
			category.type === "number"
				? Number(valueOf(a)) - Number(valueOf(b))
				: category.type === "date" || category.type === "bool"
					? valueOf(b).localeCompare(valueOf(a))
					: valueOf(a).localeCompare(valueOf(b), i18n.language),
		);
		return [...Map.groupBy(sorted, (item) => labelOf(valueOf(item)))];
	}, [category, items, t, i18n.language]);
	return groups.map(([label, some]) => (
		<section className="space-y-2" key={label}>
			<h3 className="font-medium text-muted-foreground text-sm">{label}</h3>
			<ItemRows items={some} paths tree={tree} />
		</section>
	));
}

function Value({
	category,
	value,
	tree,
}: {
	readonly category: PlainRow;
	readonly value: string;
	readonly tree: Tree;
}) {
	const { t } = useTranslation("knowledge");
	const items = valuesOf(category, tree).find((one) => one.value === value)?.items ?? [];
	return (
		<div className="space-y-5">
			<div>
				<h2 className="font-heading font-semibold text-2xl tracking-tight">{value}</h2>
				<p className="text-muted-foreground text-sm">
					{String(category.name)} · {t("inside", { count: items.length })}
				</p>
			</div>
			{items.length > 0 ? <ItemRows items={items} key={value} paths tree={tree} /> : null}
		</div>
	);
}
