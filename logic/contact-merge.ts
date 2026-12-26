// Two contacts that are the same become one: what points at the second points at the first, and whoever still names the
// second by its id is given the first (`became`), also a document that can't be changed any more.

import { type Action, type Look, Refused, type Stored, type Tx, words } from "../kit/define.ts";
import { alike, CHANNEL, CONTACT, reachKey } from "./contact-reach.ts";

/** Only the kept contact says what it is, its number and what it is shown as. */
const OWN = ["type", "reference_id", "import_id", "display_name", "display_name_override", "also_at"];
const REACHED = ["email", "phone", "billing_email"] as const;

/** An e-mail or phone as it is compared; one that is neither, an extension, as it is written. */
const as = (value: Stored | undefined) => reachKey(value) || String(value ?? "").trim();

async function into(tx: Tx, id: string, other: string): Promise<void> {
	if (id === other) throw new Refused("A contact can't be merged with itself.");
	const kept = (await tx.get(CONTACT, id))!;
	const gone = (await tx.get(CONTACT, other))!;
	if (kept.type !== gone.type) throw new Refused("An organization and a person can't be merged.");

	const set: Record<string, Stored> = {};
	for (const [field, value] of Object.entries(gone))
		if (field !== "id" && !OWN.includes(field) && value !== null && !kept[field]) set[field] = value;
	const roles = [kept.roles, gone.roles].flatMap((all) => String(all ?? "").split(",")).filter(Boolean);
	set.roles = [...new Set(roles)].join(",") || null;
	if (kept.notes && gone.notes && kept.notes !== gone.notes) set.notes = `${kept.notes}\n\n${gone.notes}`;
	await tx.update(CONTACT, id, set);

	const known = new Set(
		[
			...REACHED.map((field) => set[field] ?? kept[field]),
			...(await tx.all(CHANNEL, { contact_id: id })).map((one) => one.value),
		].map((value) => as(value)),
	);
	for (const field of REACHED) {
		const value = gone[field] ?? null;
		if (value === null || known.has(as(value))) continue;
		known.add(as(value));
		await tx.insert(CHANNEL, { contact_id: id, kind: field === "phone" ? "phone" : "email", value });
	}
	for (const channel of await tx.all(CHANNEL, { contact_id: other })) {
		if (known.has(as(channel.value))) await tx.remove(CHANNEL, channel.id);
		else await tx.update(CHANNEL, channel.id, { contact_id: id });
	}

	const RELATION = "contacts.relation";
	const pairOf = (from: Stored | undefined, to: Stored | undefined, type: Stored | undefined) =>
		`${from} ${to} ${type}`;
	const there = new Set(
		(await tx.all(RELATION)).map((one) => pairOf(one.from_contact_id, one.to_contact_id, one.relation_type)),
	);
	for (const field of ["from_contact_id", "to_contact_id"] as const)
		for (const one of await tx.all(RELATION, { [field]: other })) {
			const next = { ...one, [field]: id };
			const pair = pairOf(next.from_contact_id, next.to_contact_id, next.relation_type);
			if (next.from_contact_id === next.to_contact_id || there.has(pair)) await tx.remove(RELATION, one.id);
			else await tx.update(RELATION, one.id, { [field]: id });
			there.add(pair);
		}
	for (const one of await tx.all("contacts.merged", { into_id: other }))
		await tx.update("contacts.merged", one.id, { into_id: id });
	await tx.insert("contacts.merged", { was: other, name: gone.display_name ?? null, into_id: id });
	await tx.remove(CONTACT, other);
}

export const merge: Action = {
	label: words("Merge two contacts", "Zwei Kontakte zusammenführen"),
	about:
		"Merges `other` into the contact `id`: the first stays and only gets what it lacks, the roles, notes, e-mails, " +
		"phones, relations and history of both are its own then, and offers, invoices, projects and all else show it. " +
		"Ask the person which one stays when they differ.",
	on: "contact",
	undo: true,
	input: {
		other: { type: "ref", to: CONTACT, required: true, label: words("The other one", "Der andere") },
	},
	run: async (tx, { id, input }) => {
		await into(tx, id, String(input.other));
		return { entity: CONTACT, id };
	},
};

export const duplicates: Look = {
	about:
		"Contacts that may be the same, as pairs, the likeliest first: they share a name, a VAT ID, an e-mail or a phone " +
		"(`same`). With `id`, only those of that contact.",
	input: { id: { type: "ref", to: CONTACT, label: words("Contact", "Kontakt") } },
	run: async (tx, { id }) =>
		(await alike(tx, id ? String(id) : undefined)).slice(0, 100).map(({ one, other, same }) => ({
			one: { id: one.id, name: one.display_name ?? "" },
			other: { id: other.id, name: other.display_name ?? "" },
			same,
		})),
};
