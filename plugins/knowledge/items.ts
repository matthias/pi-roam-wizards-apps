// Files and pages from outside as things in the tree: a folder for each folder, a page for a text, a table for a
// spreadsheet, and the file itself for everything else.

import type { StoredRow, Tx } from "../../kit/define.ts";
import { tableOf } from "../../logic/csv.ts";
import { tableRecords } from "../../logic/table-records.ts";
import { rowsOf } from "../../logic/tables.ts";

export const PAGE = "knowledge.page";

/** What the tables in Knowledge are made of. */
export const tables = tableRecords({
	table: PAGE,
	column: "knowledge.column",
	row: "knowledge.row",
	field: "page_id",
});

export type Incoming = {
	/** Its name for good among those it comes with: `Handbuch/Montage.pdf`, a folder's with `/` at its end. */
	readonly address: string;
	/** The one it stands in. */
	readonly parent: string | null;
	readonly title: string;
	readonly text?: string;
	/** A table, as CSV. */
	readonly table?: string;
	/** The kept file it was. */
	readonly original?: string;
	/** Another one once it changed. */
	readonly state: string;
	/** It is as it was: nothing of it was read. */
	readonly same?: true;
};

/** A file as it was read: `text` is a table's CSV where `isTable` says so. */
export type ReadFile = {
	readonly path: string;
	readonly state: string;
	readonly text?: string | undefined;
	readonly original?: string | undefined;
	readonly same?: true;
};

export const TEXT_MAX = 900_000;
const ROWS_MAX = 5_000;
const TABLE = /\.(csv|tsv|xlsx|vcf)$/i;
/** What says everything a folder's page needs: it stands for the folder. */
export const OF_FOLDER = /(^|\/)(readme|index)\.(md|markdown)$/i;
/** Read whole: the file itself says no more than its text. */
const PLAIN = /\.(md|markdown|txt|csv|tsv)$/i;

export const keepsOriginal = (path: string): boolean => !PLAIN.test(path);

const nameOf = (path: string) => path.split("/").filter(Boolean).at(-1) ?? path;
const folderOf = (path: string): string | null => /^(.*\/)[^/]+\/?$/.exec(path)?.[1] ?? null;

/** The things a folder's files are, each folder before what is in it. */
export function thingsOf(files: readonly ReadFile[]): Incoming[] {
	const folders = new Map<string, Incoming>();
	const things: Incoming[] = [];
	const folder = (address: string | null): string | null => {
		if (address === null || folders.has(address)) return address;
		const parent = folder(folderOf(address));
		folders.set(address, { address, parent, title: nameOf(address), state: "" });
		return address;
	};
	for (const { path, state, text, original, same } of files) {
		const parent = folder(folderOf(path));
		if (parent !== null && OF_FOLDER.test(path)) {
			folders.set(parent, {
				...folders.get(parent)!,
				state,
				...(text === undefined ? {} : { text }),
				...(same ? { same } : {}),
			});
			continue;
		}
		const file = original === undefined ? {} : { original };
		things.push({
			address: path,
			parent,
			title: titleOf(nameOf(path), text),
			state,
			...file,
			...(same ? { same } : {}),
			...(text === undefined ? {} : isTable(path, text) ? { table: text } : { text }),
		});
	}
	// A folder's own folder came first when it was made.
	return [...folders.values(), ...things];
}

const isTable = (path: string, text: string) => TABLE.test(path) && text.includes("\n");

/** A text is called by its first heading, a file by its name. */
function titleOf(name: string, text: string | undefined): string {
	const heading = /\.(md|markdown)$/i.test(name) ? /^#\s+(.+)$/m.exec((text ?? "").slice(0, 500))?.[1] : undefined;
	return (heading ?? name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")).trim().slice(0, 300) || name;
}

/** Writes one thing: a new one, or what changed of the page `now`. */
export async function putThing(
	tx: Tx,
	{ title, text, table, original, state, address }: Incoming,
	at: {
		readonly parent: string | null;
		readonly now?: StoredRow | undefined;
		readonly source?: string;
		readonly order?: number;
	},
): Promise<string> {
	const read = table === undefined ? undefined : tableOf(table);
	const isWhole = read !== undefined && read.columns.length > 0 && read.rows.length <= ROWS_MAX;
	const values = {
		title,
		kind: isWhole ? "table" : "page",
		// A table too large for rows is still found by its words.
		text: (isWhole ? null : (text ?? table ?? null))?.slice(0, TEXT_MAX) ?? null,
		original: original ?? null,
		parent_id: at.parent,
		...(at.source === undefined ? {} : { source_id: at.source, address, state }),
		...(at.order === undefined ? {} : { order_index: at.order }),
	};
	let id: string;
	if (at.now === undefined) id = await tx.insert(PAGE, values);
	else {
		id = at.now.id;
		if (at.now.kind === "table") await tables.empty(tx, id);
		await tx.update(PAGE, id, values);
	}
	if (isWhole) await tables.fill(tx, id, read.columns, rowsOf(read.rows));
	return id;
}
