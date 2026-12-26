// The categories in the menu: each opens to its values, a value to the pages that have it.

import { Calendar, ChevronRight, Hash, type LucideIcon, Plus, Tag, ToggleLeft, Type } from "lucide-react";
import { useEffect, useState } from "react";
import type { PlainRow } from "../../../kit/define.ts";
import { optionsOf } from "../../../logic/tables.ts";
import { isEditable } from "../../platform/editable.tsx";
import { useTranslation } from "../../platform/i18n.ts";
import { told, useRows } from "../../platform/lists.ts";
import { showsRecord } from "../../platform/point.ts";
import { records } from "../../platform/records.ts";
import { Link, useNavigate } from "../../platform/router.tsx";
import { Button } from "../../ui-core/components/ui/button.tsx";
import { cn } from "../../ui-core/utils.ts";
import { categoryAddress, type Item, type Tree } from "./data.ts";

/** So many values of a category show before the rest. */
const SHOWN = 8;
const ICONS: Readonly<Record<string, LucideIcon>> = {
	choice: Tag,
	text: Type,
	number: Hash,
	date: Calendar,
	bool: ToggleLeft,
};
export const categoryIcon = (category: PlainRow) => ICONS[String(category.type)] ?? Tag;

/** The pages that have something of a category. */
export const itemsOf = (category: PlainRow, tree: Tree): readonly Item[] =>
	tree.items.filter((item) => (item.categories[String(category.name)] ?? []).length > 0);

/** A choice's values in their order, each with the pages that have it. */
export function valuesOf(category: PlainRow, tree: Tree) {
	if (category.type !== "choice") return [];
	const name = String(category.name);
	return optionsOf(category.options).map((value) => ({
		value,
		items: tree.items.filter((item) => (item.categories[name] ?? []).includes(value)),
	}));
}

/** Makes a category; its id. */
export function useNewCategory() {
	const { t } = useTranslation("knowledge");
	const { rows } = useRows("category");
	return async (): Promise<string | undefined> => {
		const names = new Set(rows.map(({ name }) => name));
		let name = t("categories.new");
		for (let n = 2; names.has(name); n++) name = `${t("categories.new")} ${n}`;
		return (await told(records().change([{ entity: "category", set: { name } }])))?.ids[0];
	};
}

export function CategoryTree({
	at,
	tree,
}: {
	readonly at: { readonly id: string; readonly value: string | null } | undefined;
	readonly tree: Tree;
}) {
	const { t } = useTranslation("knowledge");
	const navigate = useNavigate();
	const make = useNewCategory();
	const { rows } = useRows("category");
	const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
	const shownIn = at?.value == null ? undefined : at.id;
	useEffect(() => {
		if (shownIn !== undefined) setOpen((now) => new Set([...now, shownIn]));
	}, [shownIn]);
	const toggle = (id: string) =>
		setOpen((now) => (now.has(id) ? new Set([...now].filter((one) => one !== id)) : new Set([...now, id])));
	return (
		<div className="space-y-2">
			{rows.length === 0 ? (
				<p className="px-1 text-muted-foreground text-sm leading-relaxed">{t("categories.hint")}</p>
			) : null}
			<ul>
				{rows.map((category) => {
					const { id } = category;
					const Icon = categoryIcon(category);
					const values = valuesOf(category, tree);
					const isOpen = open.has(id);
					const isAt = at?.id === id && (at.value === null || !isOpen);
					return (
						<li key={id}>
							<div
								className={cn(
									"flex h-8 items-center gap-1 rounded-md pr-2 text-sm transition-colors",
									isAt ? "bg-muted font-medium" : "hover:bg-muted/60",
								)}
								{...showsRecord("category", id)}
							>
								<button
									aria-expanded={isOpen}
									aria-label={isOpen ? t("close") : t("open")}
									className={cn(
										"grid size-6 shrink-0 place-items-center text-muted-foreground",
										values.length === 0 && "invisible",
									)}
									onClick={() => toggle(id)}
									type="button"
								>
									<ChevronRight className={cn("size-3.5 transition-transform", isOpen && "rotate-90")} />
								</button>
								<Link className="flex min-w-0 flex-1 items-center gap-2" to={categoryAddress(id)}>
									<Icon className="size-4 shrink-0 text-muted-foreground" />
									<span className="min-w-0 flex-1 truncate">{String(category.name)}</span>
									<span className="font-normal text-muted-foreground text-xs tabular-nums">
										{itemsOf(category, tree).length}
									</span>
								</Link>
							</div>
							{isOpen && values.length > 0 ? (
								<ul>
									{values.slice(0, SHOWN).map(({ value, items }) => (
										<li key={value}>
											<Link
												className={cn(
													"flex h-8 items-center gap-2 rounded-md pr-2 pl-13 text-sm transition-colors",
													at?.id === id && at.value === value
														? "bg-muted font-medium"
														: "hover:bg-muted/60",
												)}
												to={categoryAddress(id, value)}
											>
												<span className="min-w-0 flex-1 truncate">{value}</span>
												<span className="font-normal text-muted-foreground text-xs tabular-nums">
													{items.length}
												</span>
											</Link>
										</li>
									))}
									{values.length > SHOWN ? (
										<li>
											<Link
												className="flex h-8 items-center rounded-md pl-13 text-muted-foreground text-sm hover:bg-muted/60"
												to={categoryAddress(id)}
											>
												{t("more", { count: values.length - SHOWN })}
											</Link>
										</li>
									) : null}
								</ul>
							) : null}
						</li>
					);
				})}
			</ul>
			{isEditable("knowledge") ? (
				<Button
					onClick={async () => {
						const id = await make();
						if (id !== undefined) navigate(categoryAddress(id));
					}}
					size="sm"
					variant="ghost"
				>
					<Plus className="size-4" />
					{t("categories.add")}
				</Button>
			) : null}
		</div>
	);
}
