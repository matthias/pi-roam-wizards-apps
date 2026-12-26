// Setup: what a website and documents say of an organization, gathered here, checked by a person, then taken over into the
// apps that keep it. It writes into no other app itself: its page does, as the person, and agents do with their tools.

import {
	type App,
	type Entity,
	type EntityName,
	Refused,
	type Stored,
	type StoredRow,
	type Tx,
	words,
} from "../../kit/define.ts";
import { columnsOf, isContacts } from "../../logic/contact-table.ts";
import { parseCsv } from "../../logic/csv.ts";
import type { Site, Topic } from "../../logic/site/read.ts";

const SOURCE = "setup.source";
const FINDING = "setup.finding";

const atTheEnd =
	(entity: EntityName): NonNullable<Entity["start"]> =>
	async (tx) => {
		const rows = await tx.all(entity);
		return { order_index: Math.max(-1, ...rows.map((row) => Number(row.order_index ?? 0))) + 1 };
	};
const place = { type: "decimal", decimals: 0, label: words("Position", "Position"), start: 0 } as const;

const TOPIC: Readonly<Record<Topic, ReturnType<typeof words>>> = {
	home: words("Home page", "Startseite"),
	imprint: words("Imprint", "Impressum"),
	contact: words("Contact", "Kontakt"),
	about: words("About us", "Über uns"),
	services: words("Services", "Leistungen"),
	prices: words("Prices", "Preise"),
	references: words("References", "Referenzen"),
	team: words("Team", "Team"),
	questions: words("Questions", "Fragen"),
	terms: words("Terms", "AGB"),
	other: words("Other", "Sonstiges"),
};

/** Where something found belongs in the app Organization: a field of the profile, or a new record of a list. */
export const TARGETS = ["profile", "fact", "link", "color", "font"] as const;
export type Target = (typeof TARGETS)[number];

type Found = {
	readonly target: Target;
	readonly field?: string;
	readonly label: string;
	readonly value: string;
	readonly note?: string;
};

function foundIn({ language, profile, facts, links, colors, fonts }: Site): Found[] {
	const say = (en: string, de: string) => (language === "de" ? de : en);
	return [
		...Object.entries(profile).map(([field, value]) => ({ target: "profile" as const, field, label: field, value })),
		...facts.map(({ value }) => ({
			target: "fact" as const,
			label: say("Register court", "Firmenbuchgericht"),
			value,
		})),
		...links.map(({ label, url }) => ({ target: "link" as const, label, value: url })),
		...colors.map(({ value }, at) => ({
			target: "color" as const,
			// What a stylesheet calls it says nothing to people.
			label: at === 0 ? say("Accent", "Akzent") : `${say("Colour", "Farbe")} ${at + 1}`,
			value,
		})),
		...fonts.map(({ family, weights, headings }) => ({
			target: "font" as const,
			label: headings ? say("Headings", "Überschriften") : "Text",
			value: family,
			note: weights,
		})),
	];
}

/** The records of Organization something found may be there in already, and the field that says so. */
const THERE = {
	fact: ["organization.fact", "label"],
	link: ["organization.link", "url"],
	color: ["organization.color", "value"],
	font: ["organization.font", "family"],
} as const;

/** What Organization has in its place: the same, another, or none. */
async function there(tx: Tx, found: Found): Promise<"same" | "another" | "none"> {
	if (!(await tx.has("organization"))) return "none";
	const now = async (): Promise<Stored | undefined> => {
		if (found.target === "profile") return (await tx.only("organization.profile"))[found.field!];
		const [entity, field] = THERE[found.target];
		const of = found.target === "fact" ? found.label : found.value;
		const row = (await tx.all(entity)).find((one) => String(one[field] ?? "").toLowerCase() === of.toLowerCase());
		return row === undefined ? undefined : found.target === "fact" ? row.value : found.value;
	};
	const value = await now();
	if (value === undefined || value === null || value === "") return "none";
	return String(value).replace(/\s+/g, "") === found.value.replace(/\s+/g, "") ? "same" : "another";
}

const isTaken = (row: StoredRow) => row.taken === 1;

/** Where a document goes when nobody says: a table of contacts to Contacts, another nowhere, a picture to the brand, the rest to Knowledge. */
function goesOf(title: string, text: Stored | undefined): string {
	if (/\.(jpe?g|png|gif|svg|webp|avif|heic|ai|eps|mp4|mov)$/i.test(title)) return "brand";
	if (!/\.(csv|tsv|xlsx|vcf)$/i.test(title)) return "knowledge";
	const [head = []] = parseCsv(String(text ?? "").slice(0, 20_000));
	return isContacts(columnsOf(head)) ? "contacts" : "none";
}

export const setupApp: App = {
	name: "setup",
	label: words("Setup", "Einrichtung"),
	intro: words(
		"Reads your website and documents, and fills in the other apps with what you choose.",
		"Liest deine Website und Dokumente ein und füllt die anderen Apps mit dem, was du auswählst.",
	),
	about: "Sets up an organization: its website and documents are gathered here, what they say then goes into Organization, Contacts, Knowledge and the other apps. You write into those apps yourself; mark here what is done with `taken`.",
	skills: {
		"set-up-organization": "a new organization or installation, from a domain, documents or nothing at all",
		"import-website": "taking a website over: services, team, references, questions",
		"import-documents": "PDFs, Word and Excel files: brand guides, price lists, terms, old offers and invoices",
	},
	entities: {
		source: {
			label: words("source", "Quelle"),
			plural: words("Sources", "Quellen"),
			about: 'A page of the website or a document with its text. A table is CSV. `look` "text" reads a long one in parts.',
			title: "title",
			columns: ["title", "kind", "topic", "goes", "taken"],
			sort: { field: "order_index" },
			start: async (tx, values) => ({
				...(await atTheEnd(SOURCE)(tx, values)),
				...(values.goes === undefined ? { goes: goesOf(String(values.title ?? ""), values.text) } : {}),
			}),
			prompts: [
				words("Put this where it belongs", "Dorthin übernehmen, wo es hingehört"),
				words("Say what is in it for us", "Sagen, was davon für uns wichtig ist"),
			],
			fields: {
				title: { type: "text", max: 300, label: words("Title", "Titel"), required: true },
				kind: {
					type: "choice",
					options: { page: words("Web page", "Webseite"), document: words("Document", "Dokument") },
					label: words("Kind", "Art"),
					start: "document",
				},
				topic: { type: "choice", options: TOPIC, label: words("About", "Thema") },
				url: { type: "text", max: 2_000, label: words("Address", "Adresse") },
				text: { type: "text", long: true, max: 900_000, label: words("Text", "Text") },
				original: { type: "file", label: words("File", "Datei") },
				goes: {
					type: "choice",
					options: {
						knowledge: words("Knowledge", "Wissen"),
						contacts: words("Contacts", "Kontakte"),
						brand: words("Brand", "Marke"),
						none: words("Nowhere", "Nicht übernehmen"),
					},
					label: words("Goes to", "Kommt in"),
				},
				taken: { type: "bool", label: words("Taken over", "Übernommen"), start: 0 },
				order_index: place,
			},
		},
		finding: {
			label: words("finding", "Fund"),
			plural: words("Findings", "Gefundenes"),
			about: "One thing the website says that belongs in Organization: a field of its profile (`field`), a fact, a link, a colour, a font.",
			title: "label",
			columns: ["label", "value", "target", "chosen", "taken"],
			sort: { field: "order_index" },
			start: atTheEnd(FINDING),
			fields: {
				label: { type: "text", max: 200, label: words("Name", "Name"), required: true },
				value: { type: "text", long: true, max: 1_000_000, label: words("Value", "Wert") },
				target: {
					type: "choice",
					options: {
						profile: words("Organization", "Organisation"),
						fact: words("Fact", "Angabe"),
						link: words("Link", "Link"),
						color: words("Colour", "Farbe"),
						font: words("Font", "Schrift"),
					},
					label: words("Belongs to", "Gehört zu"),
					required: true,
				},
				field: { type: "text", max: 60, label: words("Field", "Feld"), about: "Of the organization's profile." },
				note: { type: "text", max: 200, label: words("Note", "Notiz"), about: "Of a font: its weights." },
				chosen: { type: "bool", label: words("Take over", "Übernehmen"), start: 1 },
				taken: { type: "bool", label: words("Taken over", "Übernommen"), start: 0 },
				order_index: place,
			},
		},
		state: {
			label: words("setup", "Einrichtung"),
			plural: words("Setup", "Einrichtung"),
			title: "website",
			single: true,
			columns: ["website", "finished"],
			sort: { field: "website" },
			// An organization that has its name already needs nobody led here.
			start: async (tx) => ({ finished: (await tx.only("organization.profile")).name ? 1 : 0 }),
			fields: {
				website: { type: "text", max: 500, label: words("Website", "Website") },
				finished: { type: "bool", label: words("Finished", "Fertig"), start: 0 },
			},
		},
	},
	actions: {
		read_site: {
			label: words("Read the website", "Website einlesen"),
			about: "Reads an organization's website: name, address, tax numbers, logo, colours and fonts as findings, and up to 15 pages as sources. What was read before and not taken over is replaced. Pages drawn by scripts alone say little.",
			undo: true,
			input: {
				address: {
					type: "text",
					max: 500,
					label: words("Address", "Adresse"),
					required: true,
					about: "mueller.at",
				},
			},
			run: async (tx, { input, fetched }) => {
				const { site, failed } = (fetched ?? {}) as { readonly site?: Site; readonly failed?: string };
				if (site === undefined) throw new Refused(`${input.address} can't be read. ${failed ?? ""}`.trim());
				for (const row of await tx.all(FINDING)) if (!isTaken(row)) await tx.remove(FINDING, row.id);
				for (const row of await tx.all(SOURCE, { kind: "page" }))
					if (!isTaken(row)) await tx.remove(SOURCE, row.id);
				for (const found of foundIn(site)) {
					const now = await there(tx, found);
					if (now === "same") continue;
					await tx.insert(FINDING, {
						label: found.label,
						value: found.value,
						target: found.target,
						field: found.field ?? null,
						note: found.note ?? null,
						// What a person wrote stays, unless they choose otherwise.
						chosen: now === "none" ? 1 : 0,
					});
				}
				const read = new Set((await tx.all(SOURCE)).map(({ url }) => url));
				for (const { url, title, topic, text } of site.pages) {
					if (read.has(url)) continue;
					// The imprint is in the findings.
					const goes = topic === "imprint" || topic === "contact" ? "none" : "knowledge";
					await tx.insert(SOURCE, { kind: "page", url, title, topic, text, goes });
				}
				await tx.only("setup.state");
				await tx.update("setup.state", "only", { website: site.url });
				return {
					entity: "setup.state",
					id: "only",
					note: `${(await tx.all(FINDING)).length} findings, ${site.pages.length} pages from ${site.url}.`,
				};
			},
		},
	},
	looks: {
		text: {
			about: "A source's text from a letter on, `next` where it goes on.",
			input: {
				source: { type: "ref", to: SOURCE, label: words("Source", "Quelle"), required: true },
				from: { type: "decimal", decimals: 0, label: words("From", "Ab"), start: 0 },
				length: { type: "decimal", decimals: 0, label: words("Length", "Länge"), start: 20_000 },
			},
			run: async (tx, input) => {
				const source = await tx.get(SOURCE, String(input.source));
				if (source === undefined) throw new Refused("There is no such source.");
				const text = String(source.text ?? "");
				const from = Math.max(0, Number(input.from));
				const end = from + Math.min(100_000, Math.max(1, Number(input.length)));
				return {
					title: String(source.title),
					text: text.slice(from, end),
					next: end < text.length ? end : null,
					total: text.length,
				};
			},
		},
		sources: {
			about: "Every source without its text: what it is about, how long it is, how it begins, whether it is taken over.",
			input: {},
			run: async (tx) =>
				(await tx.all(SOURCE)).map((row) => ({
					id: row.id,
					title: String(row.title),
					kind: String(row.kind),
					topic: row.topic ?? null,
					url: row.url ?? null,
					goes: row.goes ?? null,
					taken: isTaken(row),
					letters: String(row.text ?? "").length,
					begins: String(row.text ?? "").slice(0, 200),
				})),
		},
	},
};
