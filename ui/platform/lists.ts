// Lists a page shows and adds to in place.

import type { Static } from "@earendil-works/pi-roam/v1";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import type { Plain, PlainRow } from "../../kit/define.ts";
import type { Filter } from "../../kit/shapes.ts";
import { useQuery, useQueryClient } from "./query.ts";
import { allOf, records } from "./records.ts";

const NONE: PlainRow[] = [];

/** All records of an entity, in its order. */
export function useRows(entity: string, filter?: Static<typeof Filter>[]) {
	const { data, isLoading } = useQuery({
		queryKey: ["rows", entity, filter],
		queryFn: ({ signal }) => allOf({ entity, ...(filter === undefined ? {} : { filter }) }, signal),
	});
	return { rows: data ?? NONE, isLoading };
}

/** Runs `work` and shows why it failed, if it did. */
export function told<T>(work: Promise<T>): Promise<T | undefined> {
	return work.catch((error: unknown) => {
		toast.error(error instanceof Error ? error.message : String(error));
		return undefined;
	});
}

/** Adds and removes records of an entity; `fresh` is the one just added, for its text to be typed. */
export function useAdding(entity: string) {
	const [fresh, setFresh] = useState<string>();
	const client = useQueryClient();
	const add = useCallback(
		async (set: Record<string, Plain>) => {
			const made = await told(records().change([{ entity, set }]));
			setFresh(made?.ids[0]);
			await client.invalidateQueries({ queryKey: ["rows"] });
			return made?.ids[0];
		},
		[entity, client],
	);
	const set = useCallback(
		(id: string, values: Record<string, Plain>) => told(records().change([{ entity, id, set: values }])),
		[entity],
	);
	const remove = useCallback((id: string) => told(records().change([{ entity, id, remove: true }])), [entity]);
	return { fresh, add, set, remove };
}

const kept = new Map<string, Promise<string>>();

/** The file a record's field names, as an address to show it from. A file never changes, so each is read once. */
export function useKeptFile(entity: string, id: string, field: string, file: Plain | undefined): string | undefined {
	return useQuery({
		queryKey: ["file", file],
		enabled: typeof file === "string",
		queryFn: () => {
			const name = String(file);
			const url = kept.get(name) ?? records().file(entity, id, field).then(URL.createObjectURL);
			kept.set(name, url);
			url.catch(() => kept.delete(name));
			return url;
		},
	}).data;
}

/** Saves the file a record's field names to the person's downloads. */
export async function download(entity: string, id: string, field: string): Promise<void> {
	const file = await told(records().file(entity, id, field));
	if (file !== undefined) save(file, file.name);
}

export function save(blob: Blob, name: string): void {
	const link = document.createElement("a");
	link.href = URL.createObjectURL(blob);
	link.download = name;
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** The name of a file as a title. */
export const titleOf = (name: string) => name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
