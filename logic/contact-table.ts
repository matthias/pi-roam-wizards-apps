// A table of contacts as other programs write it: which column is which field, and which organisation and person each
// line names.

import { type Words, words } from "../kit/define.ts";
import { type Columns as ColumnsOf, matched, type TableImport } from "./import.ts";

/** Fields of a contact a column can fill; `company` and `position` belong to the person's place of work. */
const LABELS = {
	company: words("Company", "Firma"),
	position: words("Position", "Position"),
	full_name: words("Full name", "Ganzer Name"),
	name_prefix: words("Title before the name", "Titel"),
	first_name: words("First name", "Vorname"),
	last_name: words("Last name", "Nachname"),
	email: words("E-mail", "E-Mail"),
	email_2: words("Another e-mail", "Weitere E-Mail"),
	phone: words("Phone", "Telefon"),
	mobile: words("Mobile", "Mobil"),
	address_street: words("Street", "Straße"),
	address_info: words("Address line 2", "Adresszusatz"),
	address_zip: words("Postcode", "PLZ"),
	address_city: words("City", "Ort"),
	address_country: words("Country", "Land"),
	vat_id: words("VAT ID", "UID-Nummer"),
	tax_id: words("Tax number", "Steuernummer"),
	registration_number: words("Company register", "Firmenbuch"),
	website_contact: words("Website", "Website"),
	reference_id: words("Number", "Nummer"),
	roles: words("Roles", "Rollen"),
	notes: words("Notes", "Notizen"),
} as const satisfies Record<string, Words>;
export type ContactField = keyof typeof LABELS;

/** What columns are called, folded and without anything but letters and digits. */
const NAMES: readonly (readonly [ContactField, RegExp])[] = [
	["vat_id", /^(uid|ust|umsatzsteuer(?!nummer)|vat|mwst)/],
	["tax_id", /^(steuernummer|taxnumber|taxid|umsatzsteuernummer)/],
	["registration_number", /^(firmenbuch|handelsregister|fn$|hrb|registernummer|companyregister)/],
	[
		"reference_id",
		/^(kundennummer|kundennr|kontaktnummer|kdnr|debitor|customernumber|customerid|nummer$|nr$|number$)/,
	],
	["email", /^(email|mail|emailadresse|emailaddress|primaryemail)|email1?value|emailaddress/],
	["email_2", /^(email|mail|weitereemail|zweiteemail|secondaryemail)/],
	["address_info", /^(adresszusatz|adresszeile2|address2|addressline2|zusatz)/],
	["address_street", /^(strasse|street|anschrift|adresse$|address$|address1|addressline1|businessstreet)/],
	["address_zip", /^(plz|postleitzahl|zip|postcode|postalcode|businesspostalcode)/],
	["address_city", /^(ort$|stadt|city|town|wohnort|businesscity)/],
	["address_country", /^(land$|staat|country|laendercode|businesscountry)/],
	["website_contact", /^(web|homepage|url|internet)/],
	["mobile", /^(mobil|handy|cell)/],
	["phone", /^(telefon|tel$|telnr|phone|businessphone|primaryphone|telephone)|phone1?value/],
	["first_name", /^(vorname|firstname|givenname)/],
	["last_name", /^(nachname|familienname|lastname|surname|familyname|zuname)/],
	["name_prefix", /^(titel$|title$|akadgrad|akademischertitel|nameprefix|anredetitel)/],
	["position", /^(position|funktion|jobtitle|berufsbezeichnung|organizationtitle|organization1title|role$)/],
	["company", /^(firma|firmenname|firmenwortlaut|unternehmen|organisation|organization|company|kunde$|customer$)/],
	["full_name", /^(name$|fullname|displayname|ansprechpartner|ansprechperson|kontakt$|contact$|kontaktname)/],
	["roles", /^(rolle|kategorie|gruppe|art$|typ$|type$|category|labels)/],
	["notes", /^(notiz|bemerkung|kommentar|anmerkung|notes?$|comment)/],
];

export type Columns = ColumnsOf<ContactField>;

/** The field each column says it holds, each field once; columns that say nothing known are left out. */
export function columnsOf(head: readonly string[]): Columns {
	const found = matched(NAMES, head);
	const taken = new Set(Object.values(found));
	// A list of companies calls them just "Name".
	const [name] = Object.entries(found).find(([, field]) => field === "full_name") ?? [];
	const people = taken.has("first_name") || taken.has("last_name") || taken.has("company");
	if (name !== undefined && !people && (taken.has("vat_id") || taken.has("registration_number")))
		found[name] = "company";
	return found;
}

const namesSomeone = (has: ReadonlySet<string>) => has.has("company") || has.has("full_name") || has.has("last_name");

export const CONTACT_TABLE: TableImport = {
	fields: Object.fromEntries(Object.entries(LABELS).map(([name, label]) => [name, { label }])),
	columnsOf,
	ready: (columns) => namesSomeone(new Set(Object.values(columns))),
	needs: words(
		"A column has to name the company or the person.",
		"Eine Spalte muss die Firma oder die Person nennen.",
	),
};

/** Whether a table looks like contacts: it names someone, and says how to reach them. */
export function isContacts(columns: Columns): boolean {
	const has = new Set(Object.values(columns));
	return (
		namesSomeone(has) &&
		(["email", "phone", "mobile", "address_city", "address_zip", "vat_id"] as const).some((one) => has.has(one))
	);
}

type Values = Readonly<Record<string, string>>;
export type Named = {
	readonly organisation?: Values;
	readonly person?: Values;
	/** What the person is there. */
	readonly position?: string;
};

const LEGAL = /\b(gmbh|ag|kg|og|ohg|ug|se|e\.\s?u|e\.\s?v|gesbr|ltd|limited|inc|llc|s\.?r\.?l|verein)\b/i;
const OF_ORGANISATION = ["vat_id", "tax_id", "registration_number", "website_contact"];
const OF_PERSON = ["name_prefix", "first_name", "last_name"];

/** Whom one line of a table names; none when it names nobody. */
export function namedIn(cells: Partial<Record<ContactField, string>>): Named | undefined {
	const { company, position, full_name, ...rest } = Object.fromEntries(
		Object.entries(cells).map(([field, cell]) => [field, field === "notes" ? cell : cell.replace(/\s+/g, " ")]),
	) as typeof cells;
	let organisation = company;
	const own: Record<string, string> = { ...rest };
	if (full_name !== undefined && own.last_name === undefined && own.first_name === undefined) {
		if (organisation === undefined && LEGAL.test(full_name)) organisation = full_name;
		else if (full_name !== organisation) {
			const words = full_name.split(" ");
			own.last_name = words.pop()!;
			if (words.length > 0) own.first_name = words.join(" ");
		}
	}
	const isPerson = own.first_name !== undefined || own.last_name !== undefined;
	if (organisation === undefined) return isPerson ? { person: own } : undefined;
	const entries = Object.entries(own);
	if (!isPerson) return { organisation: { legal_name: organisation, ...own } };
	// Of a person at a company: its address and tax numbers are the company's, how to reach them the person's.
	const isTheirs = (key: string) =>
		!OF_ORGANISATION.includes(key) && !key.startsWith("address_") && key !== "reference_id" && key !== "roles";
	return {
		organisation: {
			legal_name: organisation,
			...Object.fromEntries(entries.filter(([key]) => !isTheirs(key) && !OF_PERSON.includes(key))),
		},
		person: Object.fromEntries(entries.filter(([key]) => isTheirs(key))),
		...(position === undefined ? {} : { position }),
	};
}
