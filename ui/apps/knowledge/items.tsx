// Things of the tree as a page shows them: folders as cards, everything else as rows.

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "../../platform/i18n.ts";
import { showsRecord } from "../../platform/point.ts";
import { Link } from "../../platform/router.tsx";
import { Button } from "../../ui-core/components/ui/button.tsx";
import { addressOf, type Item, iconOf, isFolder, type Tree, when } from "./data.ts";

/** So many rows show before the rest is asked for. */
const SHOWN = 40;

export function Marks({ item }: { readonly item: Item }) {
	const values = Object.values(item.categories).flat();
	return values.length === 0 ? null : (
		<span className="flex min-w-0 flex-wrap gap-1">
			{values.slice(0, 2).map((value) => (
				<span
					className="max-w-40 truncate rounded-full bg-muted px-2 py-0.5 text-muted-foreground text-xs"
					key={value}
				>
					{value}
				</span>
			))}
		</span>
	);
}

/** Folders as cards: what fills them and how much stands in them. */
export function FolderCards({ items, tree }: { readonly items: readonly Item[]; readonly tree: Tree }) {
	const { t, i18n } = useTranslation("knowledge");
	return (
		<div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
			{items.map((item) => {
				const Icon = iconOf(item, tree);
				const source = tree.filledBy(item.id);
				const inside = tree.of(item.id).length;
				return (
					<Link
						className="ui-card-elevated flex min-w-0 flex-col gap-3 p-4 transition-colors hover:border-ring"
						key={item.id}
						to={addressOf(item.id)}
						{...showsRecord("page", item.id)}
					>
						<span className="grid size-9 place-items-center rounded-lg bg-muted text-muted-foreground">
							<Icon className="size-4.5" />
						</span>
						<span className="min-w-0">
							<span className="block truncate font-medium text-sm">{item.title}</span>
							<span className="block truncate text-muted-foreground text-xs">
								{source === undefined
									? t("inside", { count: inside })
									: source.problem
										? t("source.failed")
										: source.read_at
											? `${t("inside", { count: inside })} · ${when(String(source.read_at), i18n.language)}`
											: t("source.reading")}
							</span>
						</span>
					</Link>
				);
			})}
		</div>
	);
}

/** Things as rows: what each is, where it stands, what it is about, when it changed. */
export function ItemRows({
	items,
	tree,
	paths = false,
}: {
	readonly items: readonly Item[];
	readonly tree: Tree;
	/** Say where each stands. */
	readonly paths?: boolean;
}) {
	const { t, i18n } = useTranslation("knowledge");
	const [shown, setShown] = useState(SHOWN);
	return (
		<div className="space-y-2">
			<ul className="ui-card-elevated divide-y divide-border-soft overflow-hidden">
				{items.slice(0, shown).map((item) => {
					const Icon = iconOf(item, tree);
					const path = tree
						.above(item.id)
						.map(({ title }) => title)
						.join(" › ");
					const below = paths ? path : (item.begins ?? "");
					return (
						<li key={item.id} {...showsRecord("page", item.id)}>
							<Link
								className="flex min-h-11 items-center gap-3 px-4 py-2 transition-colors hover:bg-muted"
								to={addressOf(item.id)}
							>
								<Icon className="size-4 shrink-0 text-muted-foreground" />
								<span className="min-w-0 flex-1">
									<span className="block truncate text-sm">{item.title}</span>
									{below === "" ? null : (
										<span className="block truncate text-muted-foreground text-xs">{below}</span>
									)}
								</span>
								<span className="max-sm:hidden">
									<Marks item={item} />
								</span>
								{item.changed === null ? null : (
									<span className="w-20 shrink-0 text-right text-muted-foreground text-xs tabular-nums">
										{when(item.changed, i18n.language)}
									</span>
								)}
							</Link>
						</li>
					);
				})}
			</ul>
			{items.length > shown ? (
				<Button onClick={() => setShown(shown + 5 * SHOWN)} size="sm" variant="ghost">
					<ChevronDown className="size-4" />
					{t("more", { count: items.length - shown })}
				</Button>
			) : null}
		</div>
	);
}

/** What stands in a page. */
export function Inside({ items, tree }: { readonly items: readonly Item[]; readonly tree: Tree }) {
	const folders = items.filter((item) => isFolder(item, tree));
	const others = items.filter((item) => !isFolder(item, tree));
	return (
		<>
			{folders.length > 0 ? <FolderCards items={folders} tree={tree} /> : null}
			{others.length > 0 ? <ItemRows items={others} tree={tree} /> : null}
		</>
	);
}
