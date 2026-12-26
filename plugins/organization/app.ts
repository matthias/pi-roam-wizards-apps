// The organization itself: one record every other app reads its sender from, and what its documents are priced with.

import {
	type App,
	type Entity,
	type EntityName,
	type Field,
	Refused,
	type Stored,
	type StoredRow,
	type Tx,
	words,
} from "../../kit/define.ts";
import { COLUMNS_INPUT, parsed, READ_INPUT, ROWS_INPUT, tableRecords } from "../../logic/table-records.ts";
import { rowsOf } from "../../logic/tables.ts";

const place: Field = { type: "decimal", decimals: 0, label: words("Position", "Position"), start: 0 };

/** A new record goes to the end of its list. */
const atTheEnd =
	(entity: EntityName): NonNullable<Entity["start"]> =>
	async (tx) => {
		const rows = await tx.all(entity);
		return { order_index: Math.max(-1, ...rows.map((row) => Number(row.order_index ?? 0))) + 1 };
	};

const HEX = /^#[0-9a-f]{6}$/i;

/** What the organization's own tables are made of. */
const tables = tableRecords({
	table: "organization.table",
	column: "organization.column",
	row: "organization.row",
	field: "table_id",
});

const orNull = (value: StoredRow[string] | undefined) => (value === undefined || value === "" ? null : value);

/** Takes what Setup found over as it stands there, the logo with it. */
async function takeFindings(tx: Tx): Promise<number> {
	const chosen = (await tx.all("setup.finding")).filter((row) => row.chosen === 1 && row.taken !== 1);
	const profile: Record<string, Stored> = {};
	for (const { target, field, label, value, note } of chosen) {
		if (target === "profile") profile[String(field)] = orNull(value);
		else if (target === "fact") await tx.insert("organization.fact", { label: label!, value: orNull(value) });
		else if (target === "link") await tx.insert("organization.link", { label: label!, url: orNull(value) });
		else if (target === "color") await tx.insert("organization.color", { name: label!, value: orNull(value) });
		else if (target === "font")
			await tx.insert("organization.font", {
				family: orNull(value),
				role: label!,
				...(note ? { weights: note } : {}),
			});
	}
	if (Object.keys(profile).length > 0) {
		await tx.only("organization.profile");
		await tx.update("organization.profile", "only", profile);
	}
	return chosen.length;
}

const RULE_ABOUT = {
	logo: words("Logos", "Logos"),
	color: words("Colours", "Farben"),
	type: words("Typography", "Typografie"),
	voice: words("Voice", "Stimme"),
};

export const organizationApp: App = {
	name: "organization",
	label: words("Organization", "Organisation"),
	intro: words(
		"Your organization in one place: name, address and tax details, brand, prices and your own tables. Offers and invoices take them from here.",
		"Deine Organisation an einem Ort: Name, Adresse und Steuerdaten, Marke, Preise und eigene Tabellen. Angebote und Rechnungen nehmen sie von hier.",
	),
	about: "The organization itself: name, address, tax details, bank account and logo, the currency, tax rates, units and hourly rates its offers and invoices use; its brand (colours, fonts, logos, voice, rules), to follow in whatever is made for it; and its own tables of data.",
	entities: {
		profile: {
			label: words("organization", "Organisation"),
			plural: words("Organization", "Organisation"),
			title: "name",
			single: true,
			columns: ["name", "address_city", "vat_id"],
			sort: { field: "name" },
			prompts: [words("Check that nothing is missing", "Prüfen, ob etwas fehlt")],
			fields: {
				name: { type: "text", label: words("Name", "Name"), about: "The legal name." },
				brand_name: { type: "text", label: words("Brand name", "Markenname") },
				about: {
					type: "text",
					long: true,
					label: words("About", "Über uns"),
					about: "What the organization does and for whom.",
				},
				tag_line: { type: "text", label: words("Tag line", "Slogan") },
				company_type: {
					type: "choice",
					label: words("Kind of organization", "Rechtsform"),
					options: {
						sole_proprietorship: words("Sole proprietorship", "Einzelunternehmen"),
						company: words("Company", "Gesellschaft"),
						association: words("Association", "Verein"),
						public: words("Public body", "Öffentliche Einrichtung"),
					},
				},
				owner: { type: "text", label: words("Owner", "Inhaber:in") },
				managing_director: { type: "text", label: words("Managing director", "Geschäftsführung") },
				address_street: { type: "text", label: words("Street", "Straße") },
				address_street_2: { type: "text", label: words("Address line 2", "Adresszusatz") },
				address_zip: { type: "text", label: words("Postcode", "PLZ") },
				address_city: { type: "text", label: words("City", "Ort") },
				address_country: {
					type: "text",
					label: words("Country", "Land"),
					about: "Two letters: AT, DE, CH, GB. Decides the legal notes on invoices.",
				},
				email: { type: "text", label: words("E-mail", "E-Mail") },
				phone: { type: "text", label: words("Phone", "Telefon") },
				website: { type: "text", label: words("Website", "Website") },
				imprint_url: { type: "text", label: words("Imprint", "Impressum") },
				vat_id: { type: "text", label: words("VAT ID", "UID-Nummer") },
				tax_number: { type: "text", label: words("Tax number", "Steuernummer") },
				company_registration_number: { type: "text", label: words("Company register", "Firmenbuch") },
				bank_name: { type: "text", label: words("Bank", "Bank") },
				bank_account_name: { type: "text", label: words("Account holder", "Kontoinhaber:in") },
				bank_iban: { type: "text", label: words("IBAN", "IBAN") },
				bank_bic: { type: "text", label: words("BIC", "BIC") },
				logo_url: {
					type: "text",
					max: 1_000_000,
					label: words("Logo", "Logo"),
					about: "A picture: its address, or a data URL.",
				},
			},
		},
		commercial: {
			label: words("pricing", "Kaufmännisches"),
			plural: words("Pricing", "Kaufmännisches"),
			title: "currency",
			single: true,
			columns: ["currency", "no_tax_reason"],
			sort: { field: "currency" },
			fields: {
				currency: { type: "text", max: 3, label: words("Currency", "Währung"), start: "EUR", required: true },
				currency_symbol: { type: "text", max: 5, label: words("Symbol", "Symbol"), start: "€" },
				default_locale: {
					type: "text",
					max: 20,
					label: words("Language and country", "Sprache und Land"),
					start: "de-AT",
				},
				number_locale: { type: "text", max: 20, label: words("Number format", "Zahlenformat"), start: "de-DE" },
				no_tax_reason: {
					type: "text",
					label: words("Reason for no VAT", "Grund für keine USt."),
					about: "Said on documents without tax, a small business's for example.",
				},
			},
		},
		tax_rate: {
			label: words("tax rate", "Steuersatz"),
			plural: words("Tax rates", "Steuersätze"),
			title: "label",
			columns: ["label", "value", "is_default"],
			sort: { field: "order_index" },
			fields: {
				label: { type: "text", label: words("Name", "Name"), required: true },
				name: { type: "text", label: words("Short name", "Kürzel") },
				value: { type: "decimal", decimals: 2, unit: "percent", label: words("Rate", "Satz"), required: true },
				is_default: { type: "bool", label: words("Usual rate", "Üblicher Satz"), start: 0 },
				order_index: { type: "decimal", decimals: 0, label: words("Position", "Position"), start: 0 },
			},
		},
		unit: {
			label: words("unit", "Einheit"),
			plural: words("Units", "Einheiten"),
			title: "label",
			columns: ["name", "label", "singular"],
			sort: { field: "order_index" },
			fields: {
				name: { type: "text", label: words("Short name", "Kürzel"), required: true, about: "h, d, fixed, …" },
				label: { type: "text", label: words("Name", "Name"), required: true },
				singular: { type: "text", label: words("One of it", "Einzahl") },
				order_index: { type: "decimal", decimals: 0, label: words("Position", "Position"), start: 0 },
			},
		},
		discipline: {
			label: words("discipline", "Disziplin"),
			plural: words("Disciplines", "Disziplinen"),
			about: "A kind of work the organization does, and what an hour of it costs.",
			title: "name",
			columns: ["name", "short", "rate"],
			sort: { field: "order_index" },
			fields: {
				name: { type: "text", label: words("Name", "Name"), required: true },
				short: { type: "text", label: words("Short name", "Kürzel") },
				rate: { type: "decimal", decimals: 2, unit: "money", label: words("Rate per hour", "Stundensatz") },
				order_index: { type: "decimal", decimals: 0, label: words("Position", "Position"), start: 0 },
			},
		},
		fact: {
			label: words("fact", "Angabe"),
			plural: words("Facts", "Angaben"),
			about: "Something true about the organization, to use as written: opening hours, a delivery area.",
			title: "label",
			columns: ["label", "value"],
			sort: { field: "order_index" },
			start: atTheEnd("organization.fact"),
			fields: {
				label: { type: "text", label: words("Name", "Name"), required: true },
				value: { type: "text", long: true, label: words("Value", "Wert") },
				order_index: place,
			},
		},
		link: {
			label: words("link", "Link"),
			plural: words("Links", "Links"),
			about: "Where the organization is found on the web: a shop, a profile.",
			title: "label",
			columns: ["label", "url"],
			sort: { field: "order_index" },
			start: atTheEnd("organization.link"),
			fields: {
				label: { type: "text", label: words("Name", "Name"), required: true },
				url: { type: "text", max: 2000, label: words("Address", "Adresse") },
				order_index: place,
			},
		},
		color: {
			label: words("colour", "Farbe"),
			plural: words("Colours", "Farben"),
			about: "A colour of the brand. The first one without a palette is the accent.",
			title: "name",
			columns: ["name", "value", "note", "palette"],
			sort: { field: "order_index" },
			start: atTheEnd("organization.color"),
			settle: async (tx, id) => {
				const value = String((await tx.get("organization.color", id))?.value ?? "");
				if (value !== "" && !HEX.test(value)) throw new Refused(`"${value}" is no colour. Write it as #e0531b.`);
			},
			prompts: [words("Suggest colours that go with it", "Passende Farben vorschlagen")],
			fields: {
				name: { type: "text", label: words("Name", "Name") },
				value: { type: "text", max: 7, label: words("Colour", "Farbe"), required: true, about: "#e0531b" },
				note: { type: "text", label: words("Used for", "Wofür") },
				palette: {
					type: "text",
					max: 60,
					label: words("Palette", "Palette"),
					about: "Of a further use: Illustration.",
				},
				order_index: place,
			},
		},
		gradient: {
			label: words("gradient", "Verlauf"),
			plural: words("Gradients", "Verläufe"),
			title: "name",
			columns: ["name", "css", "note"],
			sort: { field: "order_index" },
			start: atTheEnd("organization.gradient"),
			settle: async (tx, id) => {
				const css = String((await tx.get("organization.gradient", id))?.css ?? "");
				if (css !== "" && !/^(linear|radial|conic)-gradient\([#\w\s.,%()-]+\)$/i.test(css))
					throw new Refused("A gradient is CSS: linear-gradient(90deg, #4b73ff 0%, #ff6d1b 100%).");
			},
			fields: {
				name: { type: "text", label: words("Name", "Name") },
				css: { type: "text", label: words("Gradient", "Verlauf"), required: true, about: "CSS, with # colours." },
				note: { type: "text", label: words("Used for", "Wofür") },
				order_index: place,
			},
		},
		font: {
			label: words("font", "Schrift"),
			plural: words("Fonts", "Schriften"),
			title: "family",
			columns: ["family", "role", "weights", "license"],
			sort: { field: "order_index" },
			start: atTheEnd("organization.font"),
			fields: {
				family: { type: "text", max: 80, label: words("Font", "Schrift"), required: true },
				role: { type: "text", label: words("Used for", "Wofür"), about: "Headings, text, …" },
				weights: { type: "text", max: 60, label: words("Weights", "Schnitte"), start: "400,700", about: "400,700" },
				license: { type: "text", label: words("Licence", "Lizenz") },
				file: { type: "file", label: words("File", "Datei") },
				order_index: place,
			},
		},
		text_style: {
			label: words("text style", "Textstil"),
			plural: words("Text styles", "Textstile"),
			title: "name",
			columns: ["name", "font_id", "size", "weight"],
			sort: { field: "order_index" },
			start: atTheEnd("organization.text_style"),
			fields: {
				name: { type: "text", max: 60, label: words("Name", "Name"), required: true },
				font_id: { type: "ref", to: "organization.font", releases: true, label: words("Font", "Schrift") },
				size: { type: "decimal", decimals: 1, label: words("Size", "Größe"), start: 160, about: "In px." },
				weight: { type: "decimal", decimals: 0, label: words("Weight", "Stärke"), start: 400 },
				line_height: { type: "decimal", decimals: 0, unit: "percent", label: words("Line", "Zeile"), start: 140 },
				tracking: { type: "decimal", decimals: 1, unit: "percent", label: words("Spacing", "Laufweite"), start: 0 },
				uppercase: { type: "bool", label: words("Capitals", "Großbuchstaben"), start: 0 },
				order_index: place,
			},
		},
		logo: {
			label: words("logo variant", "Logovariante"),
			plural: words("Logo variants", "Logovarianten"),
			about: "Further logos beside the main one, which is the organization's `logo_url`.",
			title: "title",
			columns: ["title", "note", "file"],
			sort: { field: "order_index" },
			start: atTheEnd("organization.logo"),
			fields: {
				title: { type: "text", label: words("Name", "Name"), required: true },
				note: { type: "text", label: words("Used for", "Wofür"), about: "On dark ground, small sizes, …" },
				file: { type: "file", label: words("File", "Datei") },
				order_index: place,
			},
		},
		asset: {
			label: words("brand asset", "Markenmaterial"),
			plural: words("Brand assets", "Markenmaterial"),
			about: "Pictures, documents and media of the brand.",
			title: "title",
			columns: ["title", "note", "group_name", "file"],
			sort: { field: "order_index" },
			start: atTheEnd("organization.asset"),
			fields: {
				title: { type: "text", label: words("Name", "Name"), required: true },
				note: { type: "text", label: words("What it shows", "Was es zeigt") },
				group_name: { type: "text", max: 60, label: words("Group", "Gruppe"), about: "Icons, team photos, …" },
				file: { type: "file", label: words("File", "Datei") },
				order_index: place,
			},
		},
		voice: {
			label: words("part of the voice", "Teil der Stimme"),
			plural: words("Voice", "Stimme"),
			about: "How the organization speaks: tone, audience, positioning, values. Follow it in every text for the outside.",
			title: "title",
			columns: ["title", "text"],
			sort: { field: "order_index" },
			start: atTheEnd("organization.voice"),
			prompts: [words("Put it more clearly", "Klarer formulieren")],
			fields: {
				title: { type: "text", max: 80, label: words("Title", "Titel"), required: true },
				text: { type: "text", long: true, label: words("Text", "Text") },
				order_index: place,
			},
		},
		rule: {
			label: words("brand rule", "Markenregel"),
			plural: words("Brand rules", "Markenregeln"),
			title: "text",
			columns: ["about", "mark", "text"],
			sort: { field: "order_index" },
			start: atTheEnd("organization.rule"),
			fields: {
				about: { type: "choice", options: RULE_ABOUT, label: words("About", "Betrifft"), required: true },
				mark: {
					type: "choice",
					options: {
						do: words("Do", "So"),
						dont: words("Don't", "So nicht"),
						important: words("Important", "Wichtig"),
						note: words("Note", "Hinweis"),
					},
					label: words("Kind", "Art"),
					start: "note",
				},
				text: { type: "text", max: 1000, label: words("Rule", "Regel"), required: true },
				order_index: place,
			},
		},
		table: {
			label: words("table", "Tabelle"),
			plural: words("Tables", "Tabellen"),
			about: 'A table of the organization\'s own. `look` "table" reads its rows, `act` "make_table" makes one.',
			title: "title",
			columns: ["title", "about"],
			sort: { field: "title" },
			prompts: [words("Say what stands out", "Sagen, was auffällt")],
			settle: tables.check,
			fields: {
				title: { type: "text", label: words("Title", "Titel"), required: true },
				about: { type: "text", label: words("What it holds", "Was darin steht") },
			},
		},
		...tables.entities,
	},
	actions: {
		take_findings: {
			label: words("Take over from Setup", "Aus der Einrichtung übernehmen"),
			about: "Takes over every finding of the app Setup that is chosen and not taken: profile, logo, colours, fonts, facts, links. Mark them there with `taken` afterwards. The only way to the logo: you never see a picture's data.",
			undo: true,
			run: async (tx) => {
				const count = await takeFindings(tx);
				if (count === 0) throw new Refused("Setup has no chosen finding that waits.");
				return { entity: "organization.profile", id: "only", note: `Took over ${count} findings.` };
			},
		},
		make_table: {
			label: words("Make a table", "Tabelle anlegen"),
			about: "Makes a table with its columns and first rows.",
			undo: true,
			input: {
				title: { type: "text", label: words("Title", "Titel"), required: true },
				about: { type: "text", label: words("What it holds", "Was darin steht") },
				columns: { ...COLUMNS_INPUT, required: true },
				rows: ROWS_INPUT,
			},
			run: async (tx, { input }) => {
				const table = await tx.insert("organization.table", { title: input.title!, about: input.about! });
				await tables.fill(tx, table, parsed(input.columns, "columns"), rowsOf(parsed(input.rows, "rows")));
				return { entity: "organization.table", id: table };
			},
		},
		put_rows: {
			label: words("Write rows", "Zeilen schreiben"),
			about: "Adds rows to a table, and changes the cells given of rows with an id.",
			on: "table",
			undo: true,
			input: {
				rows: { ...ROWS_INPUT, required: true },
			},
			run: async (tx, { id, input }) => {
				const ids = await tables.put(tx, id, rowsOf(parsed(input.rows, "rows")));
				return { entity: "organization.table", id, note: `rows: ${ids.join(", ")}` };
			},
		},
	},
	looks: {
		table: {
			about: "The columns and rows of a table, `total` counting all that fit.",
			input: {
				table: { type: "ref", to: "organization.table", label: words("Table", "Tabelle"), required: true },
				...READ_INPUT,
			},
			run: async (tx, input) => {
				const table = await tx.get("organization.table", String(input.table));
				if (table === undefined) throw new Refused("There is no such table.");
				return {
					id: table.id,
					title: String(table.title),
					about: table.about ?? null,
					...(await tables.read(tx, table.id, input)),
				};
			},
		},
	},
	mention: "table",
};
