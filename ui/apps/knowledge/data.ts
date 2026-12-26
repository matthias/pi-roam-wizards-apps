// What the pages of Knowledge read, and how the tree of pages is put together.

import { File, FileText, Folder, FolderSync, Globe, Image, type LucideIcon, Table2 } from "lucide-react";
import { useMemo } from "react";
import type { PlainRow } from "../../../kit/define.ts";
import { told, useRows } from "../../platform/lists.ts";
import { useQuery } from "../../platform/query.ts";
import { records } from "../../platform/records.ts";

export type Item = {
	readonly id: string;
	readonly title: string;
	readonly parent: string | null;
	readonly kind: "page" | "table";
	/** The source it comes from. */
	readonly source: string | null;
	readonly changed: string | null;
	readonly begins: string | null;
	readonly original: string | null;
	readonly categories: Readonly<Record<string, readonly string[]>>;
};
export type Tree = {
	readonly ready: boolean;
	readonly items: readonly Item[];
	readonly of: (id: string | null) => readonly Item[];
	readonly get: (id: string) => Item | undefined;
	/** The pages one stands in, the outermost first. */
	readonly above: (id: string) => readonly Item[];
	/** The source that fills a folder. */
	readonly filledBy: (id: string) => PlainRow | undefined;
	readonly source: (id: string | null) => PlainRow | undefined;
};

const NONE: Item[] = [];
export const HOME = "/mdl/knowledge";
export const addressOf = (id: string) => `${HOME}/${id}`;
export const categoryAddress = (id: string, value?: string) =>
	`${HOME}/categories/${id}${value === undefined ? "" : `?${new URLSearchParams({ value })}`}`;

const PICTURE = /\.(png|jpe?g|gif|webp|svg)$/i;

/** A page others stand in, or that a source fills. */
export const isFolder = (item: Item, tree: Tree) => tree.of(item.id).length > 0 || tree.filledBy(item.id) !== undefined;

export function iconOf(item: Item, tree: Tree): LucideIcon {
	const source = tree.filledBy(item.id);
	if (source !== undefined) return source.kind === "website" ? Globe : FolderSync;
	if (item.kind === "table") return Table2;
	if (tree.of(item.id).length > 0) return Folder;
	if (item.original !== null && PICTURE.test(item.original)) return Image;
	return item.original !== null && item.begins === null ? File : FileText;
}

export function useTree(): Tree {
	const { data } = useQuery({
		queryKey: ["knowledge", "contents"],
		queryFn: ({ signal }) => records().look<Item[]>("contents", {}, signal),
	});
	const { rows: sources } = useRows("source");
	const items = data ?? NONE;
	return useMemo(() => {
		const all = new Map(items.map((item) => [item.id, item]));
		const inside = Map.groupBy(items, ({ parent }) => parent);
		const fills = new Map(sources.map((source) => [String(source.page_id), source]));
		const known = new Map(sources.map((source) => [source.id, source]));
		return {
			ready: data !== undefined,
			items,
			of: (id) => inside.get(id) ?? NONE,
			get: (id) => all.get(id),
			above: (id) => {
				const path: Item[] = [];
				for (let at = all.get(all.get(id)?.parent ?? ""); at !== undefined && !path.includes(at); ) {
					path.unshift(at);
					at = all.get(at.parent ?? "");
				}
				return path;
			},
			filledBy: (id) => fills.get(id),
			source: (id) => known.get(id ?? ""),
		};
	}, [items, data, sources]);
}

/** Whether someone's own pages can stand in one: not in a table, nor in what a source wrote. */
export const takesPages = (item: Item) => item.kind !== "table" && item.source === null;

/** The page itself or the nearest around it that takes pages; null at the top. */
export const placeAt = (id: string, tree: Tree): string | null => {
	const item = tree.get(id);
	return item === undefined ? null : ([...tree.above(id), item].findLast(takesPages)?.id ?? null);
};

/** The last changed first. */
export const byChange = (a: Item, b: Item) => (b.changed ?? "").localeCompare(a.changed ?? "");

export async function addPage(set: Record<string, string | null>): Promise<string | undefined> {
	return (await told(records().change([{ entity: "page", set }])))?.ids[0];
}

export const move = (id: string, parent: string | null) =>
	told(records().change([{ entity: "page", id, set: { parent_id: parent } }]));

/** `vor 5 Min.`, `gestern`, `12. Okt.` */
export function when(iso: string, language: string): string {
	const then = new Date(iso);
	const near = new Intl.RelativeTimeFormat(language, { numeric: "auto", style: "short" });
	const minutes = Math.round((Date.now() - then.getTime()) / 60_000);
	if (minutes < 1) return near.format(0, "second");
	if (minutes < 60) return near.format(-minutes, "minute");
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	const days = Math.ceil((today.getTime() - then.getTime()) / 86_400_000);
	if (days <= 0) return near.format(-Math.round(minutes / 60), "hour");
	if (days < 7) return near.format(-days, "day");
	return then.toLocaleDateString(language, {
		day: "numeric",
		month: "short",
		year: days > 300 ? "numeric" : undefined,
	});
}
