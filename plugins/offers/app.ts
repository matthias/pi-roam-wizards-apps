// Offers: what the organization offers to whom, written in blocks, ready, then accepted.

import { type App, type Drawn, type Stored, type StoredRow, type Tx, words } from "../../kit/define.ts";
import {
	BLOCK_FIELDS,
	BLOCKS_ABOUT,
	blockStart,
	checkBlocks,
	copyBlocks,
	numberAfter,
	numberBlocks,
	recipientOf,
	SHOWN_FIELDS,
	settleTaxes,
	TAXED_AS,
	TOTAL_FIELDS,
	totalsOf,
	usualOf,
} from "../../logic/commercial/blocks.ts";
import { dateIn, OWN_FIELDS, paper, pricingOf, type Sender, senderOf } from "../../logic/commercial/document.ts";
import { addDays } from "../../logic/commercial/index.ts";

const text = (en: string, de: string) => ({ type: "text", label: words(en, de) }) as const;
const long = (en: string, de: string) => ({ type: "text", long: true, label: words(en, de) }) as const;
const date = (en: string, de: string) => ({ type: "date", label: words(en, de) }) as const;
const NUMBER = { prefix: "offer_id_prefix", offset: "offer_id_offset", postfix: "offer_id_postfix" };

/** The number after the highest there is, for offers called `used`. */
export const nextOfferNumber = (
	settings: { readonly [field: string]: unknown },
	used: readonly string[],
	year: string,
) => numberAfter(settings, NUMBER, used, year);

async function nextNumber(tx: Tx): Promise<string> {
	const used = (await tx.all("offers.offer")).map((offer) => String(offer.offer_number));
	return nextOfferNumber(await tx.only("offers.settings"), used, tx.today.slice(0, 4));
}

/** What of a client only the document says. */
async function clientOf(tx: Tx, client: Stored | undefined): Promise<Record<string, Stored>> {
	const contact = client ? await tx.get("contacts.contact", String(client)) : undefined;
	return {
		recipient_of: client ?? null,
		recipient_contact: contact?.contact_name ?? null,
		recipient_vat_id: contact?.vat_id ?? null,
	};
}

async function start(tx: Tx, values: Readonly<Record<string, Stored>>): Promise<Record<string, Stored>> {
	const settings = await tx.only("offers.settings");
	const pricing = await pricingOf(tx, "offers.settings");
	const at = String(values.offer_date ?? tx.today);
	const contact = values.client_id ? await tx.get("contacts.contact", String(values.client_id)) : undefined;
	const recipient = contact === undefined ? undefined : recipientOf(contact);
	return {
		offer_number: values.offer_number ?? (await nextNumber(tx)),
		offer_date: at,
		valid_until: values.valid_until ?? addDays(at, Number(settings.valid_until_days)),
		introduction: values.introduction ?? settings.default_intro ?? null,
		final_notes: values.final_notes ?? settings.default_final_notes ?? null,
		currency: values.currency ?? pricing.currency!,
		default_tax_rate: values.default_tax_rate ?? pricing.default_tax_rate!,
		no_tax_reason: values.no_tax_reason ?? pricing.no_tax_reason!,
		recipient_name: values.recipient_name ?? recipient?.name ?? null,
		recipient_address: values.recipient_address ?? recipient?.address ?? null,
		recipient_email: values.recipient_email ?? recipient?.email ?? null,
		...(await clientOf(tx, values.client_id)),
	};
}

async function settle(tx: Tx, id: string): Promise<void> {
	const offer = (await tx.get("offers.offer", id))!;
	const blocks = await tx.all("offers.block", { offer_id: id });
	checkBlocks(blocks);
	await numberBlocks(tx, "offers.block", blocks);
	const taxes = offer.status === "draft" ? await settleTaxes(tx, "offers.block", offer, blocks) : {};
	const { net, tax, gross } = totalsOf(blocks, usualOf({ ...offer, ...taxes }));
	const next: Record<string, Stored> = { ...taxes, net, tax, gross };
	if (offer.status === "draft") {
		next.sender = null;
		if (offer.recipient_of !== offer.client_id) Object.assign(next, await clientOf(tx, offer.client_id));
	} else if (offer.sender === null) next.sender = JSON.stringify(await senderOf(tx, "offers.settings"));
	if (offer.status !== "draft" && offer.approved_at === null) {
		next.approved_at = tx.at;
		next.approved_by_name = tx.who.name;
	}
	if (offer.status === "accepted" && offer.accepted_at === null) next.accepted_at = tx.at;
	if (offer.status === "draft") Object.assign(next, { approved_at: null, approved_by_name: null });
	if (offer.status !== "accepted") next.accepted_at = null;
	if (Object.entries(next).some(([field, value]) => offer[field] !== value)) await tx.update("offers.offer", id, next);
}

async function document(tx: Tx, offer: StoredRow): Promise<Drawn> {
	const text = (name: string) => String(offer[name] ?? "");
	// Ready, it stays as it was checked, whatever the organization is called by now.
	const sender = offer.sender ? (JSON.parse(text("sender")) as Sender) : await senderOf(tx, "offers.settings");
	const contactName = text("recipient_contact");
	const de = sender.language === "de";
	return paper({
		sender,
		recipient: {
			name: text("recipient_name"),
			lines: [
				text("recipient_address"),
				offer.show_contact_name === 1 ? contactName : "",
				offer.show_contact_email === 1 ? text("recipient_email") : "",
				text("recipient_custom_info"),
			],
		},
		facts: [
			[de ? "Angebotsnummer" : "Offer no.", text("offer_number")],
			[de ? "Angebotsdatum" : "Date", dateIn(sender, offer.offer_date)],
			[de ? "Gültig bis" : "Valid until", dateIn(sender, offer.valid_until)],
			[de ? "Ihre Referenz" : "Your reference", text("reference")],
		],
		title: text("title"),
		introduction: offer.introduction,
		notes: offer.final_notes,
		head: offer,
		blocks: await tx.all("offers.block", { offer_id: offer.id }),
		placeholders: {
			recipient: {
				company_name: text("recipient_name"),
				contact_name: contactName,
				email: text("recipient_email"),
				address_full: text("recipient_address").replaceAll("\n", ", "),
				vat_id: text("recipient_vat_id"),
			},
			offer: {
				title: text("title"),
				offer_number: text("offer_number"),
				reference: text("reference"),
				created_at: dateIn(sender, offer.offer_date),
				valid_until: dateIn(sender, offer.valid_until),
			},
		},
		file: text("offer_number"),
	});
}

/** The first version of an offer's chain. */
const firstOf = (offer: StoredRow): string => String(offer.parent_offer_id ?? offer.id);

export const offersApp: App = {
	name: "offers",
	label: words("Offers", "Angebote"),
	intro: words(
		"Write offers together with an agent, change them where they stand, and send them as a PDF.",
		"Schreib Angebote gemeinsam mit einem Agenten, ändere sie direkt an Ort und Stelle und verschick sie als PDF.",
	),
	adds: words("New offer", "Neues Angebot"),
	about: "Offers to contacts: written as a draft, ready once they are checked, accepted when the client says yes.",
	uses: ["contacts", "organization"],
	mention: "offer",
	entities: {
		offer: {
			label: words("offer", "Angebot"),
			plural: words("Offers", "Angebote"),
			about:
				"Make it with title and client_id (a contact's id); number, dates, texts and recipient are filled in. Its " +
				"positions are blocks.",
			title: "title",
			columns: ["title", "offer_number", "recipient_name", "status", "offer_date", "gross"],
			sort: { field: "offer_date", down: true },
			prompts: [
				words("Check it for mistakes", "Auf Fehler prüfen"),
				words("Improve the texts", "Texte verbessern"),
				words("Make it cheaper", "Günstiger machen"),
				words("Write the invoice", "Rechnung schreiben"),
			],
			start,
			settle,
			document,
			fields: {
				title: { ...text("Title", "Titel"), required: true },
				offer_number: { ...text("Number", "Nummer"), required: true },
				status: {
					type: "choice",
					label: words("Status", "Status"),
					start: "draft",
					required: true,
					options: {
						draft: words("Draft", "Entwurf"),
						ready: words("Ready", "Bereit"),
						accepted: words("Accepted", "Angenommen"),
					},
				},
				client_id: { type: "ref", to: "contacts.contact", label: words("Client", "Kunde") },
				recipient_name: text("Recipient", "Empfänger"),
				recipient_address: long("Address", "Adresse"),
				recipient_email: text("E-mail", "E-Mail"),
				recipient_custom_info: long("More about the recipient", "Zusatz zum Empfänger"),
				recipient_contact: { ...text("Contact person", "Ansprechperson"), by: "app" },
				recipient_vat_id: { ...text("Recipient's VAT ID", "UID-Nummer des Empfängers"), by: "app" },
				recipient_of: { ...text("Recipient of", "Empfänger von"), by: "app", hidden: true },
				sender: { ...long("Sender", "Absender"), by: "app", hidden: true, max: 2_000_000 },
				show_contact_name: { type: "bool", label: words("Show the contact", "Ansprechperson zeigen"), start: 1 },
				show_contact_email: { type: "bool", label: words("Show the e-mail", "E-Mail zeigen"), start: 1 },
				reference: text("Reference", "Referenz"),
				offer_date: date("Date", "Datum"),
				valid_until: date("Valid until", "Gültig bis"),
				introduction: long("Introduction", "Einleitung"),
				final_notes: long("Closing notes", "Schlusstext"),
				internal_notes: { ...long("Internal notes", "Interne Notizen"), about: "Never on the document." },
				currency: { ...text("Currency", "Währung"), max: 3 },
				default_tax_rate: {
					type: "decimal",
					decimals: 2,
					unit: "percent",
					label: words("Usual VAT", "Übliche USt."),
				},
				no_tax_reason: text("Reason for no VAT", "Grund für keine USt."),
				billing_type: {
					type: "choice",
					label: words("Billing", "Abrechnung"),
					start: "fixed_price",
					options: {
						fixed_price: words("Fixed price", "Fixpreis"),
						time_and_materials: words("By time", "Nach Aufwand"),
						retainer: words("Retainer", "Retainer"),
						recurring: words("Recurring", "Wiederkehrend"),
					},
				},
				billing_interval: {
					type: "choice",
					label: words("Interval", "Intervall"),
					options: {
						monthly: words("Monthly", "Monatlich"),
						quarterly: words("Quarterly", "Quartalsweise"),
						yearly: words("Yearly", "Jährlich"),
					},
				},
				billing_plan: {
					...long("Billing plan", "Abrechnungsplan"),
					about: 'JSON: {"mode":"full_on_delivery"|"deposit_balance"|"milestones","milestones":[{"description","date","percent"}]}',
				},
				retainer_amount: { type: "decimal", decimals: 2, label: words("Retainer", "Retainer-Betrag") },
				spillover_rules: long("Unused hours", "Übertrag"),
				allows_fixed_positions: {
					type: "bool",
					label: words("Fixed positions too", "Auch Fixpositionen"),
					start: 0,
				},
				usage_based: { type: "bool", label: words("By usage", "Nach Verbrauch"), start: 0 },
				...SHOWN_FIELDS,
				sent_at: text("Sent", "Versendet"),
				approved_at: { ...text("Ready since", "Bereit seit"), by: "app" },
				approved_by_name: { ...text("Checked by", "Geprüft von"), by: "app" },
				accepted_at: { ...text("Accepted", "Angenommen am"), by: "app" },
				contract_signed_at: text("Contract signed", "Vertrag unterschrieben"),
				contract_notes: long("Contract notes", "Notizen zum Vertrag"),
				version_number: { type: "decimal", decimals: 0, label: words("Version", "Version"), start: 1, by: "app" },
				parent_offer_id: { ...text("First version", "Erste Version"), by: "app" },
				...TAXED_AS,
				...TOTAL_FIELDS,
			},
		},
		block: {
			label: words("block", "Block"),
			plural: words("Blocks", "Blöcke"),
			about: BLOCKS_ABOUT,
			title: "title",
			columns: ["title", "amount", "unit", "cost_per_item", "tax"],
			sort: { field: "order_index" },
			parent: { entity: "offers.offer", field: "offer_id" },
			start: blockStart("offers.block", "offers.offer", "offer_id"),
			prompts: [words("Write this in more detail", "Ausführlicher beschreiben"), words("Shorter", "Kürzer")],
			fields: {
				offer_id: { type: "ref", to: "offers.offer", label: words("Offer", "Angebot"), required: true },
				...BLOCK_FIELDS,
			},
		},
		settings: {
			label: words("offer settings", "Angebots-Einstellungen"),
			plural: words("Offer settings", "Angebots-Einstellungen"),
			title: "offer_id_prefix",
			single: true,
			columns: ["offer_id_prefix"],
			sort: { field: "offer_id_prefix" },
			fields: {
				offer_id_prefix: {
					...text("Numbers start with", "Nummern beginnen mit"),
					start: "ang-{year}-",
					about: "{year} is the year.",
				},
				offer_id_offset: {
					type: "decimal",
					decimals: 0,
					label: words("First number", "Erste Nummer"),
					start: 1000,
				},
				offer_id_postfix: text("Numbers end with", "Nummern enden mit"),
				default_intro: long("Usual introduction", "Übliche Einleitung"),
				default_final_notes: long("Usual closing notes", "Üblicher Schlusstext"),
				valid_until_days: {
					type: "decimal",
					decimals: 0,
					label: words("Days an offer stands", "Gültig in Tagen"),
					start: 30,
					required: true,
				},
				...OWN_FIELDS,
			},
		},
	},
	actions: {
		new_version: {
			label: words("New version", "Neue Version"),
			about: "Copies an offer with its blocks as a new draft, one version higher.",
			on: "offer",
			undo: true,
			run: async (tx, { id }) => {
				const offer = (await tx.get("offers.offer", id))!;
				const first = firstOf(offer);
				const later = await tx.all("offers.offer", { parent_offer_id: first });
				const { id: _, ...values } = offer;
				const made = await tx.insert("offers.offer", {
					...values,
					offer_number: await nextNumber(tx),
					status: "draft",
					sent_at: null,
					contract_signed_at: null,
					contract_notes: null,
					parent_offer_id: first,
					version_number: Math.max(1, ...later.map((one) => Number(one.version_number))) + 1,
				});
				const at = { entity: "offers.block", field: "offer_id" } as const;
				await copyBlocks(tx, { ...at, id }, { ...at, id: made });
				return { entity: "offers.offer", id: made };
			},
		},
	},
};
