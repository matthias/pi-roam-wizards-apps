// What happened with a contact: e-mails, calls, meetings, what an agent did or waits for. Other plugins, agents and
// wizards write it here (README of Contacts); the full text stays where it was written.

import {
	type Action,
	type Entry,
	type Look,
	Refused,
	type Stored,
	type StoredRow,
	type Told,
	type Tx,
	words,
} from "../kit/define.ts";
import { CONTACT, reachedBy } from "./contact-reach.ts";

const ENTRIES_MAX = 200;
const TITLE_MAX = 300;
const SUMMARY_MAX = 2_000;
const SHOWN = 20;

/** What the page has a name for; any other word is shown as it is. */
export const KINDS = ["email", "call", "message", "meeting", "agent", "file"] as const;

type Given = Readonly<Record<string, unknown>>;

function givenIn(text: Stored | undefined): Given[] {
	let given: unknown;
	try {
		given = JSON.parse(String(text));
	} catch {
		// Said below.
	}
	const list = Array.isArray(given) ? given : [given];
	if (list.length === 0 || list.some((one) => typeof one !== "object" || one === null || Array.isArray(one)))
		throw new Refused('"entries" is a list of entries: [{"contacts":["<id>"],"kind":"call","title":"…"}].');
	if (list.length > ENTRIES_MAX) throw new Refused(`At most ${ENTRIES_MAX} entries at once.`);
	return list as Given[];
}

const KEYS = [
	...["contacts", "addresses", "kind", "at", "direction", "title", "summary", "link"],
	...["source", "source_id", "open"],
];

function textIn(given: Given, key: string, max: number): string | null {
	const value = given[key];
	if (value === undefined || value === null || value === "") return null;
	if (typeof value !== "string") throw new Refused(`"${key}" is a text.`);
	if (value.length > max) throw new Refused(`"${key}" takes at most ${max} characters: the rest stays at its source.`);
	return value.trim() || null;
}

function listIn(given: Given, key: string): string[] {
	const value = given[key];
	if (value === undefined || value === null) return [];
	if (!Array.isArray(value) || value.length > 100 || value.some((one) => typeof one !== "string"))
		throw new Refused(`"${key}" is a list of at most 100 texts.`);
	return value;
}

function timeIn(tx: Tx, given: Given): string {
	const text = textIn(given, "at", 40);
	if (text === null) return tx.at;
	const at = /^\d{4}-\d{2}-\d{2}/.test(text) ? new Date(text) : undefined;
	if (at === undefined || Number.isNaN(at.getTime())) throw new Refused('"at" is a time like 2027-01-31T14:30:00Z.');
	return at.toISOString();
}

/** Pages show it as a link: nothing but an address of the web. */
function linkIn(given: Given): string | null {
	const link = textIn(given, "link", 2_000);
	if (link !== null && !/^https?:\/\/[^\s]+$/i.test(link)) throw new Refused('"link" starts with https://.');
	return link;
}

/** The contact an id means now, also one that was merged into another. */
async function contactIn(tx: Tx, id: string): Promise<string> {
	let now: string | undefined = id;
	while (now !== undefined) {
		if ((await tx.get(CONTACT, now)) !== undefined) return now;
		const [merged]: readonly StoredRow[] = await tx.all("contacts.merged", { was: now });
		now = merged === undefined ? undefined : String(merged.into_id);
	}
	throw new Refused(`There is no contact with the id "${id}".`);
}

export const log: Action = {
	label: words("Add to the history", "In den Verlauf schreiben"),
	about:
		`Writes what happened with contacts into their history: \`entries\`, a list of up to ${ENTRIES_MAX}. An entry has ` +
		"`contacts` (ids) or `addresses` (e-mails and phones: finds whose they are; makes no contact), `kind` " +
		`(${KINDS.join(", ")}, or your own word), \`title\`, and where known \`at\` (ISO time; else now), \`direction\` ` +
		"(in, out), `summary` (what matters, not the whole text), `link` (https, to the original), `source` (who keeps " +
		"the original) with `source_id` (its id there: written again, the entry is replaced, never doubled), `open` (true " +
		"while you work on it or wait for something: write it again with the same source and source_id and false when it " +
		"is done). Notes about the contact itself belong in its notes. Has no undo; `forget` deletes an entry.",
	undo: false,
	input: {
		entries: { type: "text", long: true, max: 1_000_000, required: true, label: words("Entries", "Einträge") },
	},
	run: async (tx, { input }) => {
		const given = givenIn(input.entries);
		const owners = await reachedBy(tx, [...new Set(given.flatMap((one) => listIn(one, "addresses")))]);
		const unknown = new Set<string>();
		let written = 0;
		let left = 0;
		let first = "";
		for (const [nr, one] of given.entries()) {
			const wrong = Object.keys(one).find((key) => !KEYS.includes(key));
			if (wrong !== undefined) throw new Refused(`An entry has no "${wrong}". It has: ${KEYS.join(", ")}.`);
			const about = new Set<string>();
			for (const id of listIn(one, "contacts")) about.add(await contactIn(tx, id));
			const addresses = listIn(one, "addresses");
			if (about.size === 0 && addresses.length === 0)
				throw new Refused('An entry names its "contacts" or their "addresses".');
			for (const address of addresses) {
				const ids = owners.get(address) ?? [];
				if (ids.length === 0) unknown.add(address);
				for (const id of ids) about.add(id);
			}
			const title = textIn(one, "title", TITLE_MAX);
			if (title === null) throw new Refused('An entry needs a "title".');
			const direction = one.direction ?? null;
			if (direction !== null && direction !== "in" && direction !== "out")
				throw new Refused('"direction" is in or out.');
			if (one.open !== undefined && typeof one.open !== "boolean") throw new Refused('"open" is true or false.');
			const source = textIn(one, "source", 100);
			const sourceId = textIn(one, "source_id", 1_000);
			// An agent's own ids are its session's: two sessions may use the same.
			const own = source ?? (tx.who.kind === "agent" ? `agent ${tx.who.id}` : "");
			if (sourceId !== null && own === "") throw new Refused('A "source_id" needs its "source".');
			const id = tx.log.idOf(
				sourceId === null ? `${tx.at} ${nr} ${await tx.next("entries")}` : `${own}\n${sourceId}`,
			);
			const was = sourceId === null ? undefined : await tx.log.get(id);
			if (about.size === 0 || was?.gone) {
				left++;
				continue;
			}
			const entry: Entry = {
				id,
				// What was open and is written again without a time began when it began.
				at: was !== undefined && !one.at ? was.at : timeIn(tx, one),
				about: [...about],
				kind: textIn(one, "kind", 40) ?? (tx.who.kind === "agent" ? "agent" : "message"),
				direction,
				title: title.replace(/\s+/g, " "),
				summary: textIn(one, "summary", SUMMARY_MAX),
				link: linkIn(one),
				source,
				open: one.open === true,
				who: tx.who,
			};
			tx.log.put(entry);
			first ||= entry.about[0]!;
			written++;
		}
		const nobody = [...unknown].slice(0, 20).join(", ");
		return {
			entity: CONTACT,
			id: first,
			note:
				`Wrote ${written}${left === 0 ? "" : `, left out ${left}`}.` +
				(nobody === "" ? "" : ` No contact has: ${nobody}. Nothing was made for them.`),
		};
	},
};

export const forget: Action = {
	label: words("Delete from the history", "Aus dem Verlauf löschen"),
	about: "Deletes an entry of the history (`entry`: its id) for good. Its source can't bring it back by writing it again.",
	undo: false,
	approval: true,
	input: { entry: { type: "text", required: true, label: words("Entry", "Eintrag") } },
	run: async (tx, { input }) => {
		const entry = await tx.log.get(String(input.entry));
		if (entry === undefined || entry.gone) throw new Refused("There is no such entry.");
		tx.log.put({
			...entry,
			about: [],
			title: "",
			summary: null,
			link: null,
			open: false,
			gone: true,
			who: { ...entry.who, name: "" },
		});
		return { entity: CONTACT, id: entry.about[0] ?? "" };
	},
};

/** The contact, those merged into it, and the people of an organization with those merged into them. */
async function around(tx: Tx, id: string): Promise<string[]> {
	const people = await tx.all("contacts.relation", { to_contact_id: id });
	const now = new Set([id, ...people.map((one) => String(one.from_contact_id))]);
	const before = (await tx.all("contacts.merged")).filter((one) => now.has(String(one.into_id)));
	return [...now, ...before.map((one) => String(one.was))];
}

export const history: Look = {
	about:
		"What happened with a contact, the newest first: e-mails, calls, meetings, what agents did or wait for (`open`). " +
		"An organization's has that of its people too. `more`, given back as `before`, brings the next ones.",
	input: {
		id: { type: "ref", to: CONTACT, required: true, label: words("Contact", "Kontakt") },
		before: { type: "text", label: words("Before", "Vor") },
	},
	run: async (tx, { id, before }) => {
		const contact = await tx.get(CONTACT, String(id));
		if (contact === undefined) throw new Refused(`There is no contact with the id "${id}".`);
		const [at, entry] = String(before ?? "").split(" ");
		const found = await tx.log.of(
			await around(tx, contact.id),
			SHOWN + 1,
			at && entry ? { at, id: entry } : undefined,
		);
		const shown = found.slice(0, SHOWN);
		const last = found.length > SHOWN ? shown.at(-1) : undefined;
		return {
			entries: await Promise.all(
				shown.map(
					async ({ about, who, ...one }): Promise<Told> => ({
						...one,
						who: who.name,
						about: (await Promise.all([...new Set(about)].map((one) => tx.get(CONTACT, one)))).flatMap((row) =>
							row === undefined ? [] : [{ id: row.id, name: String(row.display_name ?? "") }],
						),
					}),
				),
			),
			more: last === undefined ? null : `${last.at} ${last.id}`,
		};
	},
};

export const reached: Look = {
	about: "Whose e-mails and phones these are: the ids of the contacts for each of the `addresses` (a JSON list).",
	input: { addresses: { type: "text", long: true, required: true, label: words("Addresses", "Adressen") } },
	run: async (tx, { addresses }) => {
		let list: unknown;
		try {
			list = JSON.parse(String(addresses));
		} catch {
			// Said below.
		}
		return Object.fromEntries(await reachedBy(tx, listIn({ addresses: list ?? "" }, "addresses")));
	},
};
