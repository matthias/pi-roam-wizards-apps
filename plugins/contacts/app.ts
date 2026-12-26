// Contacts: organizations and people the organization deals with, and how they belong together.

import { type App, folded, type Stored, type StoredRow, type Tx, words } from "../../kit/define.ts";
import { numberAfter } from "../../logic/commercial/blocks.ts";
import { forget, history, log, reached } from "../../logic/contact-log.ts";
import { duplicates, merge } from "../../logic/contact-merge.ts";
import { CHANNEL, CONTACT, reachKey } from "../../logic/contact-reach.ts";
import { CONTACT_TABLE, namedIn } from "../../logic/contact-table.ts";
import { type Import, importing } from "../../logic/import.ts";

const text = (en: string, de: string) => ({ type: "text", label: words(en, de) }) as const;

/** What a contact is called: its own override, else an organisation's legal name or a person's name. */
function calledBy(row: StoredRow): string {
	const own = row.display_name_override ?? (row.type === "organisation" ? row.legal_name : null);
	if (own) return String(own);
	const parts = [row.name_prefix, row.first_name, row.middle_name, row.last_name, row.name_suffix];
	return parts.filter(Boolean).join(" ") || String(row.contact_name ?? row.legal_name ?? row.email ?? "–");
}

const NUMBER = { prefix: "id_prefix", offset: "id_offset", postfix: "id_postfix" };

/** The number after the highest there is, for contacts numbered `used`. */
export const nextReferenceId = (
	settings: { readonly [field: string]: unknown },
	used: readonly string[],
	year: string,
) => numberAfter(settings, NUMBER, used, year);

async function start(tx: Tx, values: Readonly<Record<string, Stored>>): Promise<Record<string, Stored>> {
	if (values.reference_id) return {};
	const used = (await tx.all("contacts.contact")).map((contact) => String(contact.reference_id ?? ""));
	return { reference_id: nextReferenceId(await tx.only("contacts.settings"), used, tx.today.slice(0, 4)) };
}

async function settle(tx: Tx, id: string): Promise<void> {
	const row = await tx.get(CONTACT, id);
	if (row === undefined) return;
	const also = (await tx.all(CHANNEL, { contact_id: id }))
		.flatMap(({ value }) => (value ? [String(value)] : []))
		.join(", ");
	const next = { display_name: calledBy(row), also_at: also || null };
	if (row.display_name !== next.display_name || (row.also_at ?? null) !== next.also_at)
		await tx.update(CONTACT, id, next);
}

/** What two lines about the same organisation or person share. */
function keysOf(row: Readonly<Record<string, Stored | undefined>>): string[] {
	const text = (value: Stored | undefined) => folded(String(value ?? "")).replace(/[^a-z0-9@.]/g, "");
	const name = row.legal_name ? text(row.legal_name) : `${text(row.first_name)} ${text(row.last_name)}`;
	return [
		...(row.vat_id ? [`vat ${text(row.vat_id)}`] : []),
		...(row.legal_name ? [`org ${name}`] : []),
		// People share the address of an office, and names: only both together are one person.
		...(row.legal_name ? [] : [`person ${name} ${text(row.email)}`]),
	];
}

/** Gives a contact the e-mails and phones it hasn't yet: the first of each is its main one. */
async function reachedAlso(
	tx: Tx,
	id: string,
	more: readonly { readonly kind: string; readonly value: string; readonly label?: string }[],
): Promise<boolean> {
	let added = false;
	for (const { kind, value, label } of more) {
		const now = (await tx.get(CONTACT, id))!;
		const all = [now.email, now.phone, ...(await tx.all(CHANNEL, { contact_id: id })).map((one) => one.value)];
		if (all.some((one) => one && (one === value || (reachKey(one) !== "" && reachKey(one) === reachKey(value)))))
			continue;
		if (!now[kind]) await tx.update(CONTACT, id, { [kind]: value });
		else await tx.insert(CHANNEL, { contact_id: id, kind, value, label: label ?? null });
		added = true;
	}
	return added;
}

/** Makes the contacts a table names; those there already only get what they lack. */
async function importTable(work: Import): Promise<void> {
	const { tx, input, outcome } = work;
	const settings = await tx.only("contacts.settings");
	const used = new Set<string>();
	const known = new Map<string, string>();
	for (const row of await tx.all(CONTACT)) {
		if (row.reference_id) used.add(String(row.reference_id));
		for (const key of keysOf(row)) known.set(key, row.id);
	}
	const relations = new Set(
		(await tx.all("contacts.relation")).map((row) => `${row.from_contact_id} ${row.to_contact_id}`),
	);
	let number = nextReferenceId(settings, [...used], tx.today.slice(0, 4));
	/** A number one lower: none is used up by a contact that has its own. */
	const before = (one: string) => one.replace(/\d+(?=\D*$)/, (digits) => String(Number(digits) - 1));
	const put = async (type: "organisation" | "person", given: Readonly<Record<string, string>>) => {
		const { reference_id: wanted, mobile, email_2, ...values } = given;
		const more = [
			{ kind: "phone", value: mobile, label: "mobile" },
			{ kind: "email", value: email_2 },
		].flatMap(({ value, ...one }) => (value === undefined ? [] : [{ ...one, value }]));
		const all = {
			...values,
			...(!input.roles || values.roles ? {} : { roles: String(input.roles) }),
		};
		const id = keysOf(all)
			.map((key) => known.get(key))
			.find((one) => one !== undefined);
		if (id !== undefined) {
			const now = (await tx.get(CONTACT, id))!;
			const lacks = Object.entries(all).filter(([key]) => !now[key]);
			if (lacks.length > 0) await tx.update(CONTACT, id, Object.fromEntries(lacks));
			const added = await reachedAlso(tx, id, more);
			if (lacks.length > 0 || added) outcome.filled++;
			else outcome.there++;
			return id;
		}
		const own = wanted !== undefined && !used.has(wanted);
		const reference_id = own ? wanted : number;
		used.add(reference_id);
		const made = await tx.insert(CONTACT, { type, ...all, reference_id });
		// After the highest so far: with each, looking through all again would take minutes for a long table.
		number = nextReferenceId(settings, own ? [before(number), reference_id] : [number], tx.today.slice(0, 4));
		await reachedAlso(tx, made, more);
		for (const key of keysOf(all)) known.set(key, made);
		outcome.made++;
		return made;
	};
	for (const line of work.lines) {
		const named = namedIn(line.cells);
		if (named === undefined) {
			work.leave(line, words("names nobody", "nennt niemanden"));
			continue;
		}
		const { organisation, person, position } = named;
		const at = organisation === undefined ? undefined : await put("organisation", organisation);
		const who = person === undefined ? undefined : await put("person", person);
		if (at === undefined || who === undefined || relations.has(`${who} ${at}`)) continue;
		relations.add(`${who} ${at}`);
		const relation = { from_contact_id: who, to_contact_id: at, relation_type: "works_at" };
		await tx.insert("contacts.relation", { ...relation, ...(position === undefined ? {} : { position }) });
	}
}

const { action, look } = importing({
	entity: CONTACT,
	takes: CONTACT_TABLE,
	about: "Makes the organizations and people a table names, one per line, with who works where. Who is there already only gets what they lack.",
	example: '{"Kd-Name":"company"}',
	input: {
		roles: {
			type: "text",
			label: words("Roles", "Rollen"),
			about: "For all of them where the table says none: client, supplier.",
		},
	},
	run: importTable,
});

export const contactsApp: App = {
	name: "contacts",
	label: words("Contacts", "Kontakte"),
	intro: words(
		"The companies and people you deal with. Type them in, import a table, or have an agent keep them.",
		"Die Firmen und Menschen, mit denen du zu tun hast. Tipp sie ein, importiere eine Tabelle oder lass sie von einem Agenten pflegen.",
	),
	adds: words("New contact", "Neuer Kontakt"),
	about: "Organizations and people the organization deals with. Offers and invoices go to a contact.",
	uses: ["offers", "invoices", "projects"],
	mention: "contact",
	skills: {
		"import-contacts": "customers, suppliers and people from Excel, CSV, an address book, e-mails or documents",
	},
	entities: {
		contact: {
			label: words("contact", "Kontakt"),
			plural: words("Contacts", "Kontakte"),
			about: "An organization is named by legal_name, a person by first_name and last_name.",
			title: "display_name",
			columns: ["display_name", "type", "email", "phone", "address_city"],
			sort: { field: "display_name" },
			prompts: [
				words("Fill in what is missing", "Fehlendes ergänzen"),
				words("Write an offer", "Angebot schreiben"),
				words("Find duplicates", "Dubletten suchen"),
			],
			became: { entity: "merged", was: "was", now: "into_id" },
			start,
			settle,
			fields: {
				display_name: { ...text("Name", "Name"), by: "app", derived: true },
				type: {
					type: "choice",
					label: words("Kind", "Art"),
					start: "organisation",
					required: true,
					options: {
						organisation: words("Organization", "Organisation"),
						person: words("Person", "Person"),
					},
				},
				legal_name: text("Legal name", "Firmenname"),
				legal_form: text("Legal form", "Rechtsform"),
				contact_name: text("Contact person", "Ansprechperson"),
				name_prefix: text("Title before the name", "Titel"),
				first_name: text("First name", "Vorname"),
				middle_name: text("Middle name", "Zweiter Vorname"),
				last_name: text("Last name", "Nachname"),
				name_suffix: text("Title after the name", "Titel nachgestellt"),
				birth_name: text("Birth name", "Geburtsname"),
				phonetic_name: text("Pronounced", "Aussprache"),
				display_name_override: text("Shown as", "Angezeigt als"),
				email: text("E-mail", "E-Mail"),
				billing_email: text("E-mail for invoices", "E-Mail für Rechnungen"),
				phone: text("Phone", "Telefon"),
				also_at: {
					...text("Also reached at", "Auch erreichbar"),
					by: "app",
					derived: true,
					about: "Its other e-mails and phones: change them as records of channel.",
				},
				address_street: text("Street", "Straße"),
				address_info: text("Address line 2", "Adresszusatz"),
				address_zip: text("Postcode", "PLZ"),
				address_city: text("City", "Ort"),
				address_country: text("Country", "Land"),
				vat_id: text("VAT ID", "UID-Nummer"),
				tax_id: text("Tax number", "Steuernummer"),
				registration_number: text("Company register", "Firmenbuch"),
				court_of_registration: text("Register court", "Firmenbuchgericht"),
				website_contact: text("Website", "Website"),
				website_impress: text("Imprint", "Impressum"),
				logo_url: text("Logo", "Logo"),
				reference_id: text("Number", "Nummer"),
				import_id: { ...text("Imported as", "Importiert als"), hidden: true },
				roles: {
					...text("Roles", "Rollen"),
					about: "Comma-separated, without spaces: client,partner,supplier,team, or one of your own",
				},
				notes: { ...text("Notes", "Notizen"), long: true },
			},
		},
		channel: {
			label: words("e-mail or phone", "E-Mail oder Telefon"),
			plural: words("More e-mails and phones", "Weitere E-Mails und Telefone"),
			about: "Another e-mail or phone of a contact, beside its main ones (email, phone).",
			title: "value",
			columns: ["value", "kind", "label"],
			sort: { field: "created_at" },
			parent: { entity: CONTACT, field: "contact_id" },
			fields: {
				contact_id: { type: "ref", to: CONTACT, label: words("Contact", "Kontakt"), required: true },
				kind: {
					type: "choice",
					label: words("Kind", "Art"),
					required: true,
					options: { email: words("E-mail", "E-Mail"), phone: words("Phone", "Telefon") },
				},
				value: text("Address or number", "Adresse oder Nummer"),
				label: { ...text("Label", "Bezeichnung"), about: "What it is for: work, private, mobile." },
			},
		},
		merged: {
			label: words("merged contact", "zusammengeführter Kontakt"),
			plural: words("Merged contacts", "Zusammengeführte Kontakte"),
			about: "Written by the action merge: a contact that became another one.",
			title: "name",
			columns: ["name", "into_id"],
			sort: { field: "created_at" },
			parent: { entity: CONTACT, field: "into_id" },
			fields: {
				was: { ...text("Id", "Id"), by: "app", required: true },
				name: { ...text("Name", "Name"), by: "app" },
				into_id: {
					type: "ref",
					to: CONTACT,
					by: "app",
					label: words("Merged into", "Zusammengeführt mit"),
					required: true,
				},
			},
		},
		relation: {
			label: words("relation", "Beziehung"),
			plural: words("Relations", "Beziehungen"),
			about: "Who works at, belongs to or is a client of which organization.",
			title: "relation_type",
			columns: ["from_contact_id", "relation_type", "to_contact_id", "position"],
			sort: { field: "relation_type" },
			parent: { entity: "contacts.contact", field: "from_contact_id" },
			fields: {
				from_contact_id: { type: "ref", to: "contacts.contact", label: words("Who", "Wer"), required: true },
				to_contact_id: { type: "ref", to: "contacts.contact", label: words("At", "Bei"), required: true },
				relation_type: {
					type: "choice",
					label: words("Relation", "Beziehung"),
					start: "works_at",
					required: true,
					options: {
						works_at: words("works at", "arbeitet bei"),
						member_of: words("member of", "Mitglied von"),
						client_of: words("client of", "Kunde von"),
					},
				},
				label: text("Label", "Bezeichnung"),
				position: text("Position", "Position"),
				department: text("Department", "Abteilung"),
				role: text("Role", "Rolle"),
				is_primary: { type: "bool", label: words("Main", "Hauptkontakt"), start: 0 },
				valid_from: { type: "date", label: words("From", "Von") },
				valid_to: { type: "date", label: words("Until", "Bis") },
			},
		},
		settings: {
			label: words("contact settings", "Kontakt-Einstellungen"),
			plural: words("Contact settings", "Kontakt-Einstellungen"),
			title: "id_prefix",
			single: true,
			columns: ["id_prefix"],
			sort: { field: "id_prefix" },
			fields: {
				id_prefix: { ...text("Numbers start with", "Nummern beginnen mit"), start: "K-" },
				id_offset: { type: "decimal", decimals: 0, label: words("First number", "Erste Nummer"), start: 1000 },
				id_postfix: text("Numbers end with", "Nummern enden mit"),
				default_language: { ...text("Usual language", "Übliche Sprache"), start: "de" },
				languages: { ...text("Languages", "Sprachen"), start: "de,en", about: "Comma-separated." },
				salutations: { ...text("Salutations", "Anreden"), about: "Comma-separated." },
				role_menu: { ...text("Roles in the menu", "Rollen im Menü"), long: true, about: "JSON." },
			},
		},
	},
	actions: { import_table: action, merge, log, forget },
	looks: { import_table: look, history, duplicates, reached },
};
