// Sources: a website or a folder that fills a folder of Knowledge and keeps it up to date. What a source wrote is its
// own: it is changed there, not here, until someone takes a page over.

import { type Action, type Entity, Refused, type Stored, type StoredRow, type Tx, words } from "../../kit/define.ts";
import { type Incoming, PAGE, putThing } from "./items.ts";

export const SOURCE = "knowledge.source";

/** What reading a source brought, or why it brought nothing. */
export type Read =
	| {
			readonly things: readonly Incoming[];
			/** Addresses that couldn't be read this time: what is there of them stays. */
			readonly unread: readonly string[];
			/** So many were too much. */
			readonly more: number;
	  }
	| { readonly failed: string };

const HOUR = 3_600_000;
const EVERY: Readonly<Record<string, number>> = { hour: HOUR, day: 24 * HOUR, week: 7 * 24 * HOUR };

/** Whether it is time to read a source again. */
export function isDue({ every, read_at }: StoredRow, now: number): boolean {
	if (typeof read_at !== "string") return true;
	const span = EVERY[String(every)];
	return span !== undefined && Date.parse(read_at) + span <= now;
}

const linesOf = (text: Stored | undefined) =>
	String(text ?? "")
		.split("\n")
		.filter(Boolean);

/** Whether a source leaves `address` out: itself, or the folder it is in. */
export function leavesOut(source: StoredRow): (address: string) => boolean {
	const out = linesOf(source.left_out);
	const whole = new Set(out);
	const folders = out.filter((one) => one.endsWith("/") && !one.includes("://"));
	return (address) => whole.has(address) || folders.some((folder) => address.startsWith(folder));
}

async function leaveOut(tx: Tx, source: string, addresses: readonly string[]): Promise<void> {
	const row = await tx.get(SOURCE, source);
	if (row === undefined || addresses.length === 0) return;
	await tx.update(SOURCE, source, { left_out: [...new Set([...linesOf(row.left_out), ...addresses])].join("\n") });
}

/** Removes a page with everything in it; a source won't bring it back. */
export async function removePage(tx: Tx, id: string): Promise<void> {
	const page = await tx.get(PAGE, id);
	if (page === undefined) return;
	for (const source of await tx.all(SOURCE, { page_id: id })) await tx.remove(SOURCE, source.id);
	for (const inside of await tx.all(PAGE, { parent_id: id })) await removePage(tx, inside.id);
	if (typeof page.source_id === "string") await leaveOut(tx, page.source_id, [String(page.address)]);
	await tx.remove(PAGE, id);
}

/** Makes a source's page and those it wrote inside it a person's own. */
async function takeOver(tx: Tx, page: StoredRow): Promise<string[]> {
	const taken = [String(page.address)];
	for (const inside of await tx.all(PAGE, { parent_id: page.id, source_id: page.source_id! }))
		taken.push(...(await takeOver(tx, inside)));
	await tx.update(PAGE, page.id, { source_id: null });
	return taken;
}

/** Brings a source's folder to what was read: new things made, changed ones written again, the others removed. */
async function bring(
	tx: Tx,
	source: StoredRow,
	{ things, unread }: Extract<Read, { things: unknown }>,
): Promise<number> {
	const root = String(source.page_id);
	const there = new Map((await tx.all(PAGE, { source_id: source.id })).map((page) => [String(page.address), page]));
	const ids = new Map<string, string>();
	const out = leavesOut(source);
	for (const [order, thing] of things.entries()) {
		if (out(thing.address)) continue;
		const now = there.get(thing.address);
		const parent = (thing.parent === null ? undefined : ids.get(thing.parent)) ?? root;
		if (now !== undefined && (thing.same || now.state === thing.state)) {
			ids.set(thing.address, now.id);
			if (now.parent_id !== parent) await tx.update(PAGE, now.id, { parent_id: parent });
			continue;
		}
		ids.set(thing.address, await putThing(tx, thing, { parent, now, source: source.id, order }));
	}
	const stays = new Set([...ids.keys(), ...unread]);
	const gone = [...there].filter(([address]) => !stays.has(address)).map(([, page]) => page.id);
	const isGone = new Set(gone);
	// What still stands in one that goes moves up: a page someone wrote there, or one that couldn't be read.
	for (const id of gone)
		for (const inside of await tx.all(PAGE, { parent_id: id }))
			if (!isGone.has(inside.id)) await tx.update(PAGE, inside.id, { parent_id: root });
	const remove = async (id: string): Promise<void> => {
		if ((await tx.get(PAGE, id)) === undefined) return;
		for (const inside of await tx.all(PAGE, { parent_id: id })) await remove(inside.id);
		await tx.remove(PAGE, id);
	};
	for (const id of gone) await remove(id);
	return [...stays].filter((address) => !address.endsWith("/") || address.includes("://")).length;
}

export const source: Entity = {
	label: words("source", "Quelle"),
	plural: words("Sources", "Quellen"),
	about: "A website or a folder on a machine that fills a page's folder and is read again on its own. Made by the action `add_source`.",
	title: "title",
	columns: ["title", "kind", "every", "read_at"],
	sort: { field: "created_at" },
	fields: {
		title: { type: "text", max: 200, label: words("Name", "Name"), required: true },
		kind: {
			type: "choice",
			options: { website: words("Website", "Website"), folder: words("Folder", "Ordner") },
			label: words("Kind", "Art"),
			required: true,
			by: "app",
		},
		address: {
			type: "text",
			max: 2_000,
			label: words("Address", "Adresse"),
			required: true,
			by: "app",
			about: "Another address is another source.",
		},
		machine: { type: "text", label: words("Machine", "Computer"), by: "app" },
		page_id: { type: "ref", to: PAGE, label: words("Fills", "Füllt"), required: true, by: "app" },
		every: {
			type: "choice",
			options: {
				hour: words("Every hour", "Jede Stunde"),
				day: words("Every day", "Jeden Tag"),
				week: words("Every week", "Jede Woche"),
				never: words("Only when asked", "Nur auf Wunsch"),
			},
			label: words("Read again", "Neu lesen"),
			start: "day",
		},
		read_at: { type: "text", by: "app", derived: true, label: words("Read", "Gelesen") },
		problem: { type: "text", by: "app", derived: true, label: words("Problem", "Problem") },
		count: { type: "decimal", decimals: 0, by: "app", derived: true, label: words("Pages", "Seiten") },
		more: {
			type: "decimal",
			decimals: 0,
			by: "app",
			derived: true,
			label: words("Not read", "Nicht gelesen"),
			about: "So many were too much.",
		},
		left_out: {
			type: "text",
			long: true,
			by: "app",
			label: words("Left out", "Ausgelassen"),
			about: "Addresses the source doesn't bring back: pages deleted or taken over.",
		},
	},
};

export const sourceActions: Readonly<Record<string, Action>> = {
	add_source: {
		label: words("Add a source", "Quelle hinzufügen"),
		about: "Adds a website, or a folder on a machine of the place, as a source with a folder of its own. It is read within a minute; `refresh_source` reads it at once.",
		undo: false,
		input: {
			address: {
				type: "text",
				max: 2_000,
				label: words("Address", "Adresse"),
				required: true,
				about: "A website's, `mueller.at` or `https://docs.mueller.at/start`: the pages below it are read. Or a folder's full path, with `machine`.",
			},
			machine: { type: "text", label: words("Machine", "Computer"), about: "A folder's: the machine's id." },
			title: { type: "text", max: 200, label: words("Name", "Name") },
			parent: { type: "ref", to: PAGE, label: words("In", "In") },
		},
		run: async (tx, { input, fetched }) => {
			const { path } = (fetched ?? {}) as { readonly path?: string };
			const isFolder = input.machine !== null;
			const address = isFolder ? path : websiteOf(String(input.address));
			if (address === undefined) throw new Refused(`${input.address} is no address of a website.`);
			const same = (await tx.all(SOURCE, { address, machine: input.machine ?? null }))[0];
			if (same !== undefined) throw new Refused(`"${same.title}" is a source already.`);
			const title =
				input.title ||
				(isFolder ? address.split(/[\\/]/).findLast(Boolean) : new URL(address).host.replace(/^www\./, ""));
			const page = await tx.insert(PAGE, { title: title || address, parent_id: input.parent ?? null });
			const id = await tx.insert(SOURCE, {
				title: title || address,
				kind: isFolder ? "folder" : "website",
				address,
				machine: input.machine ?? null,
				page_id: page,
				every: isFolder ? "hour" : "week",
			});
			return { entity: SOURCE, id, note: `It fills the page ${page}.` };
		},
	},
	refresh_source: {
		label: words("Read the source", "Quelle lesen"),
		about: "Reads a source now and brings its folder up to date.",
		on: "source",
		undo: false,
		run: async (tx, { id, fetched }) => {
			const read = (fetched ?? { failed: "" }) as Read;
			const row = (await tx.get(SOURCE, id))!;
			if ("failed" in read) {
				await tx.update(SOURCE, id, { read_at: tx.at, problem: read.failed || "It can't be read here." });
				return { entity: SOURCE, id, note: `Not read: ${read.failed}` };
			}
			const count = await bring(tx, row, read);
			await tx.update(SOURCE, id, { read_at: tx.at, problem: null, count, more: read.more });
			return { entity: SOURCE, id, note: `${count} pages.` };
		},
	},
	remove_source: {
		label: words("Remove the source", "Quelle entfernen"),
		about: "Removes a source and what it wrote; with `keep`, its pages stay as pages of your own.",
		on: "source",
		undo: true,
		input: { keep: { type: "bool", label: words("Keep the pages", "Seiten behalten"), start: 0 } },
		run: async (tx, { id, input }) => {
			const row = (await tx.get(SOURCE, id))!;
			const root = String(row.page_id);
			const pages = await tx.all(PAGE, { source_id: id });
			if (input.keep) for (const page of pages) await tx.update(PAGE, page.id, { source_id: null });
			else await bring(tx, row, { things: [], unread: [], more: 0 });
			await tx.remove(SOURCE, id);
			const folder = await tx.get(PAGE, root);
			const isEmpty = (await tx.all(PAGE, { parent_id: root })).length === 0 && !folder?.text && !input.keep;
			if (isEmpty) await tx.remove(PAGE, root);
			return { entity: PAGE, id: root };
		},
	},
	take_over: {
		label: words("Make it your own page", "Als eigene Seite übernehmen"),
		about: "Makes a page a source wrote one of your own, with what it wrote inside it: it can be changed, and the source leaves it alone.",
		on: "page",
		undo: true,
		run: async (tx, { id }) => {
			const page = (await tx.get(PAGE, id))!;
			if (typeof page.source_id !== "string") throw new Refused(`"${page.title}" comes from no source.`);
			await leaveOut(tx, page.source_id, await takeOver(tx, page));
			return { entity: PAGE, id };
		},
	},
};

/** An address as people write it, whole. */
function websiteOf(given: string): string | undefined {
	const text = given.trim();
	const whole = /^https?:\/\//i.test(text) ? text : `https://${text}`;
	if (!URL.canParse(whole)) return undefined;
	const { host, href } = new URL(whole);
	return host.includes(".") || host.startsWith("localhost") ? href.replace(/#.*$/, "") : undefined;
}
