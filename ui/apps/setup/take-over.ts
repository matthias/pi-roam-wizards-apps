// Takes over what a person chose, as that person: into Organization, Contacts and Knowledge, whichever are in the place.

import type { Plain, PlainRow } from "../../../kit/define.ts";
import type { Wanted } from "../../../kit/shapes.ts";
import { titleOf } from "../../platform/lists.ts";
import { records, recordsOf, rowOf, writable } from "../../platform/records.ts";

/** A source as the app's look lists them. */
export type Source = {
	readonly id: string;
	readonly title: string;
	readonly kind: "page" | "document";
	readonly topic: string | null;
	readonly url: string | null;
	readonly goes: string | null;
	readonly taken: boolean;
	readonly letters: number;
	readonly begins: string;
};

/** Which app a source's destination is. */
export const APP_OF: Readonly<Record<string, string>> = {
	knowledge: "knowledge",
	contacts: "contacts",
	brand: "organization",
};

export const canTake = (app: string | undefined): boolean => app !== undefined && recordsOf(app)?.writes === true;

/** A write that can be taken back: the app it was in, and its change set. */
export type Written = { readonly app: string; readonly set: string };

export async function undoAll(written: readonly Written[]): Promise<void> {
	for (const { app, set } of [...written].reverse()) await writable(app).undo(set);
}

const text = (value: Plain | undefined) => (value === null || value === undefined ? "" : String(value));

/**
 * `findings` are all that wait: those left unticked are decided too, and go.
 * `written` grows with every write, so that what was done before a failure can be taken back too.
 */
export async function takeOver(
	findings: readonly PlainRow[],
	sources: readonly Source[],
	written: Written[],
): Promise<void> {
	const change = async (app: string, changes: Wanted[]) => {
		const done = await writable(app).change(changes);
		written.push({ app, set: done.set });
		return done.ids;
	};
	const taken = (entity: string, ids: readonly string[]) =>
		change(
			records().app,
			ids.map((id) => ({ entity, id, set: { taken: true } })),
		);

	const chosen = findings.filter((one) => one.chosen);
	if (chosen.length > 0) {
		const { set } = await writable("organization").act("take_findings");
		written.push({ app: "organization", set });
		await taken(
			"finding",
			chosen.map(({ id }) => id),
		);
	}
	const left = findings.filter((one) => !one.chosen);
	if (left.length > 0)
		await change(
			records().app,
			left.map(({ id }) => ({ entity: "finding", id, remove: true })),
		);

	// The website's pages stand together, those read later beside the first ones.
	let folder: string | undefined;
	const folderOf = async (url: string) => {
		const title = new URL(url).host.replace(/^www\./, "");
		if (folder !== undefined) return folder;
		const { rows } = await writable("knowledge").find({
			entity: "page",
			filter: [{ field: "title", is: "equal", value: title }],
		});
		folder = rows.find((row) => row.parent_id === null)?.id as string | undefined;
		folder ??= (await change("knowledge", [{ entity: "page", set: { title } }]))[0]!;
		return folder;
	};
	const keptIn = async (app: string, id: string) => (await writable(app).keep(await original(id))).id;

	for (const { id, goes, kind, url } of sources) {
		const source = await rowOf("source", id);
		const title = text(source.title);
		if (goes === "contacts") {
			const { set } = await writable("contacts").act("import_table", undefined, { source: id });
			written.push({ app: "contacts", set });
		} else if (goes === "brand") {
			const file = await keptIn("organization", id);
			await change("organization", [{ entity: "asset", set: { title: titleOf(title), file } }]);
		} else if (goes === "knowledge") {
			const set: Record<string, Plain> =
				kind === "page" && url !== null
					? { title, text: `${text(source.text)}\n\n[${url}](${url})`, parent_id: await folderOf(url) }
					: {
							title: titleOf(title),
							text: source.text ?? null,
							original: source.original ? await keptIn("knowledge", id) : null,
						};
			await change("knowledge", [{ entity: "page", set }]);
		}
		await taken("source", [id]);
	}
}

const original = (id: string) => records().file("source", id, "original");
