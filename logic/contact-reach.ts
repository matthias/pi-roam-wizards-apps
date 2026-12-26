// How contacts are reached and recognized: their e-mails and phones, which of them an address belongs to, and which
// contacts may be the same.

import { type EntityName, folded, type Stored, type StoredRow, type Tx } from "../kit/define.ts";

export const CONTACT: EntityName = "contacts.contact";
export const CHANNEL: EntityName = "contacts.channel";

type Row = Readonly<Record<string, Stored | undefined>>;

const text = (value: Stored | undefined) => String(value ?? "").trim();

/** An e-mail as it is compared; empty for a text that is none. */
const emailKey = (value: Stored | undefined): string => {
	const address = text(value)
		.replace(/^.*<([^>]+)>$/, "$1")
		.replace(/^mailto:/i, "")
		.toLowerCase();
	return /^\S+@\S+$/.test(address) ? address : "";
};

/** A country's code after `+` or `00`: one, two or three digits, as they are given out. */
const COUNTRY = /^(?:1|7|2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58]|\d{3})/;

/** A phone as it is compared, without country and leading zero: `+43 664 1234567` and `0664 1234567` are one. */
const phoneKey = (value: Stored | undefined): string => {
	// The zero in `+43 (0) 664` is only dialled within the country.
	const dialled = text(value)
		.replace(/^tel:/i, "")
		.replace(/\(0\)/g, "")
		.replace(/[^\d+]/g, "");
	const abroad = /^(?:\+|00)(\d+)/.exec(dialled)?.[1];
	const digits = (abroad?.replace(COUNTRY, "") ?? dialled).replace(/\D/g, "").replace(/^0+/, "");
	return digits.length < 6 ? "" : digits;
};

/** An address as it is compared, whichever of the two it is. */
export const reachKey = (value: Stored | undefined): string =>
	text(value).includes("@") ? emailKey(value) : phoneKey(value);

/** Each contact with all its e-mails and phones. */
export async function reaches(tx: Tx): Promise<{ readonly contact: StoredRow; readonly all: readonly string[] }[]> {
	const more = new Map<string, Stored[]>();
	for (const { contact_id, value } of await tx.all(CHANNEL)) {
		const id = String(contact_id);
		more.set(id, [...(more.get(id) ?? []), value ?? null]);
	}
	return (await tx.all(CONTACT)).map((contact) => ({
		contact,
		all: [contact.email, contact.phone, contact.billing_email, ...(more.get(contact.id) ?? [])]
			.map(reachKey)
			.filter(Boolean),
	}));
}

const inTeam = ({ roles }: Row) => text(roles).split(",").includes("team");

/**
 * Whom each address belongs to. One that an organization has is the organization's, not everybody's who gave it too;
 * the organization's own team is left out: they are on one side of every message.
 */
export async function reachedBy(tx: Tx, addresses: readonly string[]): Promise<ReadonlyMap<string, readonly string[]>> {
	const owners = new Map<string, StoredRow[]>();
	for (const { contact, all } of await reaches(tx))
		if (!inTeam(contact)) for (const key of new Set(all)) owners.set(key, [...(owners.get(key) ?? []), contact]);
	return new Map(
		addresses.map((address) => {
			const found = owners.get(reachKey(address)) ?? [];
			const organizations = found.filter(({ type }) => type === "organisation");
			return [address, (organizations.length > 0 ? organizations : found).map(({ id }) => id)];
		}),
	);
}

/** What a company is by law, at the end of its name: people often leave it out. */
const LEGAL_FORMS = new Set(
	"gmbh ggmbh gesmbh mbh ag og kg kgaa ohg gbr ug se eu ek ltd limited inc llc srl sarl sas bv co".split(" "),
);

const companyKey = (name: Stored | undefined): string => {
	const parts = folded(text(name))
		.split(/[\s,&]+/)
		.map((part) => part.replace(/[^a-z0-9]/g, ""))
		.filter(Boolean);
	while (parts.length > 1 && LEGAL_FORMS.has(parts.at(-1)!)) parts.pop();
	return parts.join("");
};

/** What two contacts share that may be the same. */
const SAME = ["vat", "name", "email", "phone"] as const;
export type Same = (typeof SAME)[number];

/** Pairs of contacts of the same kind that share a name, a VAT ID, an e-mail or a phone; with `id`, those of that one. */
export async function alike(
	tx: Tx,
	id?: string,
): Promise<{ readonly one: StoredRow; readonly other: StoredRow; readonly same: readonly Same[] }[]> {
	const pairs = new Map<string, { one: StoredRow; other: StoredRow; same: Set<Same> }>();
	const seen = new Map<string, StoredRow[]>();
	const plain = (value: Stored | undefined) => folded(text(value)).replace(/[^a-z0-9]/g, "");
	for (const { contact, all } of await reaches(tx)) {
		const name =
			contact.type === "organisation"
				? companyKey(contact.legal_name)
				: contact.first_name && contact.last_name
					? `${plain(contact.first_name)} ${plain(contact.last_name)}`
					: "";
		const keys: (readonly [Same, string])[] = [
			["vat", plain(contact.vat_id)],
			["name", name],
			...[...new Set(all)].map((key) => [key.includes("@") ? "email" : "phone", key] as const),
		];
		for (const [same, key] of keys) {
			if (key === "") continue;
			const at = `${contact.type} ${same} ${key}`;
			for (const other of seen.get(at) ?? []) {
				if (id !== undefined && id !== contact.id && id !== other.id) continue;
				const [one, two] = contact.id === id ? [contact, other] : [other, contact];
				const pair = pairs.get(`${one.id} ${two.id}`) ?? { one, other: two, same: new Set<Same>() };
				pair.same.add(same);
				pairs.set(`${one.id} ${two.id}`, pair);
			}
			seen.set(at, [...(seen.get(at) ?? []), contact]);
		}
	}
	return [...pairs.values()]
		.map(({ one, other, same }) => ({ one, other, same: SAME.filter((key) => same.has(key)) }))
		.sort((a, b) => b.same.length - a.same.length);
}
