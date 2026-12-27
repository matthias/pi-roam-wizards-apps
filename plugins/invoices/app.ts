// Invoices: written as a draft, then issued under the next number and final from there on. What was wrong is cancelled
// by an invoice of its own that takes it back.

import { type App, type Drawn, Refused, type Stored, type StoredRow, type Tx, words } from "../../kit/define.ts";
import {
	BLOCK_FIELDS,
	BLOCKS_ABOUT,
	blockStart,
	checkBlocks,
	copyBlocks,
	counts,
	numberAfter,
	numberBlocks,
	SHOWN_FIELDS,
	settleTaxes,
	TAXED_AS,
	TOTAL_FIELDS,
	totalsOf,
	usualOf,
} from "../../logic/commercial/blocks.ts";
import { dateIn, OWN_FIELDS, paper, pricingOf, type Sender, senderOf } from "../../logic/commercial/document.ts";
import { addDays } from "../../logic/commercial/index.ts";
import { billTime } from "../../logic/commercial/time.ts";

const text = (en: string, de: string) => ({ type: "text", label: words(en, de) }) as const;
const long = (en: string, de: string) => ({ type: "text", long: true, label: words(en, de) }) as const;
const date = (en: string, de: string) => ({ type: "date", label: words(en, de) }) as const;
const NUMBER = { prefix: "invoice_id_prefix", offset: "invoice_id_offset", postfix: "invoice_id_postfix" };

/** The number after the highest there is, for invoices called `used`. Issued ones are never deleted: it has no gaps. */
export const nextInvoiceNumber = (
	settings: { readonly [field: string]: unknown },
	used: readonly string[],
	year: string,
) => numberAfter(settings, NUMBER, used, year);

async function nextNumber(tx: Tx): Promise<string> {
	const used = (await tx.all("invoices.invoice")).flatMap(({ number }) => (number === null ? [] : [String(number)]));
	return nextInvoiceNumber(await tx.only("invoices.settings"), used, tx.today.slice(0, 4));
}

/** Whom an invoice goes to, copied from the contact: the invoice keeps it when the contact changes. */
async function recipientFrom(tx: Tx, client: Stored): Promise<Record<string, Stored>> {
	const contact = client === null ? undefined : await tx.get("contacts.contact", String(client));
	const street = [contact?.address_street, contact?.address_info].filter(Boolean).join("\n");
	return {
		recipient_of: client,
		recipient_name: contact?.display_name ?? null,
		recipient_street: street || null,
		recipient_zip: contact?.address_zip ?? null,
		recipient_city: contact?.address_city ?? null,
		recipient_country: contact?.address_country ?? null,
		recipient_email: contact?.billing_email ?? contact?.email ?? null,
		recipient_vat_id: contact?.vat_id ?? null,
	};
}

const given = (values: Readonly<Record<string, Stored>>) =>
	Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null));

async function start(tx: Tx, values: Readonly<Record<string, Stored>>): Promise<Record<string, Stored>> {
	const settings = await tx.only("invoices.settings");
	const pricing = await pricingOf(tx, "invoices.settings");
	const at = String(values.date ?? tx.today);
	const recipient = await recipientFrom(tx, values.client_id ?? null);
	return {
		...recipient,
		date: at,
		due_date: values.due_date ?? addDays(at, Number(settings.due_in_days)),
		introduction: values.introduction ?? settings.default_intro ?? null,
		final_notes: values.final_notes ?? settings.default_final_notes ?? null,
		currency: values.currency ?? pricing.currency!,
		default_tax_rate: values.default_tax_rate ?? pricing.default_tax_rate!,
		no_tax_reason: values.no_tax_reason ?? pricing.no_tax_reason!,
		...given(Object.fromEntries(Object.keys(recipient).map((name) => [name, values[name] ?? null]))),
	};
}

/** Refuses time that another invoice bills: an undo may bring back a position whose time was billed since. */
async function checkBilledOnce(tx: Tx, blocks: readonly StoredRow[]): Promise<void> {
	for (const { id } of blocks)
		for (const { entry_id } of await tx.all("invoices.billed_time", { block_id: id }))
			if ((await tx.all("invoices.billed_time", { entry_id: entry_id! })).length > 1)
				throw new Refused("Some of this time is on another invoice already.");
}

async function settle(tx: Tx, id: string): Promise<void> {
	const invoice = (await tx.get("invoices.invoice", id))!;
	const next: Record<string, Stored> = {
		display_name: invoice.number ?? invoice.title ?? invoice.recipient_name ?? "–",
	};
	if (invoice.status === "draft") {
		const blocks = await tx.all("invoices.block", { invoice_id: id });
		checkBlocks(blocks);
		await numberBlocks(tx, "invoices.block", blocks);
		await checkBilledOnce(tx, blocks);
		Object.assign(next, await settleTaxes(tx, "invoices.block", invoice, blocks));
		if (invoice.recipient_of !== invoice.client_id) Object.assign(next, await recipientFrom(tx, invoice.client_id!));
	}
	const { net, tax, gross } = totalsOf(
		await tx.all("invoices.block", { invoice_id: id }),
		usualOf({ ...invoice, ...next }),
	);
	Object.assign(next, { net, tax, gross });
	if (Object.entries(next).some(([field, value]) => invoice[field] !== value))
		await tx.update("invoices.invoice", id, next);
}

/** Refuses logged hours without a price: issued, they count as billed. Hours somebody wrote in by hand may be free. */
async function checkPriced(tx: Tx, blocks: readonly StoredRow[]): Promise<void> {
	for (const block of blocks) {
		if (!counts(block) || Number(block.cost_per_item ?? 0) !== 0) continue;
		if ((await tx.all("invoices.billed_time", { block_id: block.id })).length === 0) continue;
		throw new Refused(
			`The invoice can't be issued yet. The hours in "${block.title}" have no price: enter their unit price, or delete ` +
				"the position and mark the hours as not billable.",
		);
	}
}

/** What an invoice has to say before anybody may get it. */
async function checkComplete(tx: Tx, invoice: StoredRow, sender: Sender): Promise<void> {
	const blocks = await tx.all("invoices.block", { invoice_id: invoice.id });
	const missing = [
		...(sender.name && sender.address.length > 0
			? []
			: ["the organization's own name and address (in Organization, or in the settings of Invoices)"]),
		...(invoice.recipient_name ? [] : ["a recipient"]),
		...(blocks.some(counts) ? [] : ["a position"]),
	];
	if (missing.length > 0) throw new Refused(`The invoice can't be issued yet. It needs ${missing.join(", ")}.`);
	await checkPriced(tx, blocks);
	if (String(invoice.due_date) < String(invoice.date)) throw new Refused("The invoice is due before its own date.");
}

async function document(tx: Tx, invoice: StoredRow): Promise<Drawn> {
	const text = (name: string) => String(invoice[name] ?? "");
	// Issued, it stays as it was sent, whatever the organization is called by now.
	const sender =
		invoice.sender === null ? await senderOf(tx, "invoices.settings") : (JSON.parse(text("sender")) as Sender);
	const de = sender.language === "de";
	const corrects = invoice.corrects_id ? await tx.get("invoices.invoice", text("corrects_id")) : undefined;
	const place = [text("recipient_zip"), text("recipient_city")].filter(Boolean).join(" ");
	const lines = [text("recipient_street"), place, text("recipient_country")];
	const number = text("number") || (de ? "Entwurf" : "Draft");
	const facts: [string, string][] = [
		[
			corrects === undefined ? (de ? "Rechnungsnummer" : "Invoice no.") : de ? "Stornorechnung" : "Cancellation",
			number,
		],
		[de ? "Rechnungsdatum" : "Date", dateIn(sender, invoice.date)],
	];
	if (corrects !== undefined) facts.push([de ? "Storno zu" : "Cancels", String(corrects.number)]);
	else facts.push([de ? "Fällig am" : "Due", dateIn(sender, invoice.due_date)]);
	if (invoice.service_period) facts.push([de ? "Leistungszeitraum" : "Service period", text("service_period")]);
	facts.push([de ? "Ihre Referenz" : "Your reference", text("reference")]);
	return paper({
		sender,
		recipient: {
			name: text("recipient_name"),
			lines: [...lines, invoice.recipient_vat_id ? `${de ? "UID" : "VAT ID"} ${text("recipient_vat_id")}` : ""],
		},
		facts,
		title: text("title"),
		introduction: invoice.introduction,
		notes: invoice.final_notes,
		head: invoice,
		blocks: await tx.all("invoices.block", { invoice_id: invoice.id }),
		placeholders: {
			recipient: {
				company_name: text("recipient_name"),
				email: text("recipient_email"),
				address_full: lines.filter(Boolean).join(", ").replaceAll("\n", ", "),
				vat_id: text("recipient_vat_id"),
			},
			invoice: {
				invoice_number: number,
				issue_date: dateIn(sender, invoice.date),
				due_date: dateIn(sender, invoice.due_date),
			},
		},
		file: text("number") || text("title") || number,
		...(invoice.status === "draft" ? { mark: de ? "ENTWURF" : "DRAFT" } : {}),
	});
}

/** An action that only moves an issued invoice on. */
const moves =
	(from: readonly string[], status: string, stamp: string) =>
	async (tx: Tx, { id }: { id: string }) => {
		const invoice = (await tx.get("invoices.invoice", id))!;
		if (!from.includes(String(invoice.status)))
			throw new Refused(`The invoice is ${invoice.status}: only ${from.join(" or ")} ones can be marked ${status}.`);
		await tx.update("invoices.invoice", id, { status, [stamp]: tx.at });
		return { entity: "invoices.invoice", id } as const;
	};

const BLOCKS = { entity: "invoices.block", field: "invoice_id" } as const;

export const invoicesApp: App = {
	name: "invoices",
	label: words("Invoices", "Rechnungen"),
	intro: words(
		"Invoices with numbers without gaps, as a PDF. Once issued they stay as they are.",
		"Rechnungen mit lückenlosen Nummern, als PDF. Einmal ausgestellt bleiben sie, wie sie sind.",
	),
	adds: words("New invoice", "Neue Rechnung"),
	about: "Invoices to contacts: a draft can be changed, an issued one has its number and is final.",
	uses: ["contacts", "organization"],
	mention: "invoice",
	skills: {
		"work-on-invoices": "writing an invoice from an offer or hours, checking it against them, and getting it paid",
		"take-over-invoicing":
			"going on from another invoicing program: numbers, tax, texts and terms from its last invoices",
	},
	entities: {
		invoice: {
			label: words("invoice", "Rechnung"),
			plural: words("Invoices", "Rechnungen"),
			about:
				"Make it with title and client_id (a contact's id); dates, texts and recipient are filled in. Its positions " +
				"are blocks. The number comes with the action issue; after it nothing can be changed, only cancelled.",
			title: "display_name",
			columns: ["display_name", "title", "recipient_name", "status", "date", "due_date", "gross"],
			sort: { field: "date", down: true },
			suggests: "work-on-invoices",
			start,
			settle,
			document,
			locked: ({ status, number }) =>
				status === "draft" ? undefined : `Invoice ${number} is issued and can't be changed. Cancel it instead.`,
			fields: {
				display_name: { ...text("Name", "Name"), by: "app", derived: true },
				title: text("Title", "Titel"),
				number: { ...text("Number", "Nummer"), by: "app" },
				status: {
					type: "choice",
					label: words("Status", "Status"),
					start: "draft",
					required: true,
					by: "app",
					options: {
						draft: words("Draft", "Entwurf"),
						issued: words("Issued", "Festgeschrieben"),
						sent: words("Sent", "Versendet"),
						paid: words("Paid", "Bezahlt"),
						cancelled: words("Cancelled", "Storniert"),
					},
				},
				client_id: {
					type: "ref",
					to: "contacts.contact",
					label: words("Client", "Kunde"),
					about: "Another client brings its own recipient.",
				},
				recipient_of: { ...text("Recipient of", "Empfänger von"), by: "app", hidden: true },
				recipient_name: text("Recipient", "Empfänger"),
				recipient_street: long("Street", "Straße"),
				recipient_zip: text("Postcode", "PLZ"),
				recipient_city: text("City", "Ort"),
				recipient_country: text("Country", "Land"),
				recipient_email: text("E-mail", "E-Mail"),
				recipient_vat_id: text("VAT ID", "UID-Nummer"),
				reference: text("Reference", "Referenz"),
				date: { ...date("Date", "Datum"), required: true },
				due_date: { ...date("Due", "Fällig"), required: true },
				service_period: {
					...text("Service period", "Leistungszeitraum"),
					about: "When the work was done, as the invoice says it: Dezember 2026.",
				},
				introduction: long("Introduction", "Einleitung"),
				final_notes: long("Closing notes", "Schlusstext"),
				currency: { ...text("Currency", "Währung"), max: 3 },
				default_tax_rate: {
					type: "decimal",
					decimals: 2,
					unit: "percent",
					label: words("Usual VAT", "Übliche USt."),
				},
				no_tax_reason: text("Reason for no VAT", "Grund für keine USt."),
				...SHOWN_FIELDS,
				offer_id: { type: "ref", to: "offers.offer", label: words("From offer", "Aus Angebot"), by: "app" },
				corrects_id: { type: "ref", to: "invoices.invoice", label: words("Cancels", "Storno zu"), by: "app" },
				issued_at: { ...text("Issued", "Festgeschrieben am"), by: "app" },
				sent_at: { ...text("Sent", "Versendet am"), by: "app" },
				paid_at: { ...text("Paid", "Bezahlt am"), by: "app" },
				sender: { ...long("Sender", "Absender"), by: "app", hidden: true, max: 2_000_000 },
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
			parent: { entity: "invoices.invoice", field: "invoice_id" },
			start: blockStart("invoices.block", "invoices.invoice", "invoice_id"),
			fields: {
				invoice_id: { type: "ref", to: "invoices.invoice", label: words("Invoice", "Rechnung"), required: true },
				...BLOCK_FIELDS,
			},
		},
		billed_time: {
			label: words("billed time", "verrechnete Zeit"),
			plural: words("Billed time", "Verrechnete Zeit"),
			about: "The time entries a position bills, noted by from_time. Without the position they are open again.",
			title: "work",
			columns: ["work", "hours", "entry_id"],
			sort: { field: "created_at" },
			parent: { entity: "invoices.block", field: "block_id" },
			fields: {
				block_id: {
					type: "ref",
					to: "invoices.block",
					label: words("Position", "Position"),
					required: true,
					by: "app",
				},
				entry_id: { type: "ref", to: "time.entry", label: words("Entry", "Eintrag"), required: true, by: "app" },
				project_id: { type: "ref", to: "projects.project", label: words("Project", "Projekt"), by: "app" },
				date: { type: "date", label: words("Date", "Datum"), by: "app" },
				work: { ...text("Work", "Tätigkeit"), max: 1_000, by: "app" },
				hours: { type: "decimal", decimals: 2, label: words("Hours", "Stunden"), by: "app" },
			},
		},
		settings: {
			label: words("invoice settings", "Rechnungs-Einstellungen"),
			plural: words("Invoice settings", "Rechnungs-Einstellungen"),
			title: "invoice_id_prefix",
			single: true,
			columns: ["invoice_id_prefix"],
			sort: { field: "invoice_id_prefix" },
			fields: {
				invoice_id_prefix: {
					...text("Numbers start with", "Nummern beginnen mit"),
					start: "re-{year}-",
					about: "{year} is the year.",
				},
				invoice_id_offset: {
					type: "decimal",
					decimals: 0,
					label: words("First number", "Erste Nummer"),
					start: 1000,
				},
				invoice_id_postfix: text("Numbers end with", "Nummern enden mit"),
				default_intro: long("Usual introduction", "Übliche Einleitung"),
				default_final_notes: long("Usual closing notes", "Üblicher Schlusstext"),
				due_in_days: {
					type: "decimal",
					decimals: 0,
					label: words("Days to pay", "Zahlungsziel in Tagen"),
					start: 14,
					required: true,
				},
				...OWN_FIELDS,
			},
		},
	},
	actions: {
		from_offer: {
			label: words("From an offer", "Aus einem Angebot"),
			about: "Writes a draft invoice with the client, the title and all blocks of an offer that is ready or accepted.",
			input: { offer: { type: "ref", to: "offers.offer", label: words("Offer", "Angebot"), required: true } },
			reads: "offers",
			undo: true,
			run: async (tx, { input }) => {
				const offer = (await tx.get("offers.offer", String(input.offer)))!;
				if (offer.status === "draft") throw new Refused("The offer is still a draft.");
				const shown = Object.keys(SHOWN_FIELDS);
				const copied = [
					"title",
					"client_id",
					"reference",
					"currency",
					"default_tax_rate",
					"no_tax_reason",
					...shown,
				];
				const id = await tx.insert("invoices.invoice", {
					...Object.fromEntries(copied.map((name) => [name, offer[name] ?? null])),
					offer_id: offer.id,
				});
				await copyBlocks(tx, { entity: "offers.block", field: "offer_id", id: offer.id }, { ...BLOCKS, id });
				return { entity: "invoices.invoice", id };
			},
		},
		from_time: {
			label: words("From time", "Aus Zeiten"),
			about:
				"Writes a draft invoice for the billable hours logged on a client's projects in a time span that no invoice " +
				"bills yet: a position per project and discipline, at the discipline's rate per hour.",
			input: {
				client: {
					type: "ref",
					to: "contacts.contact",
					label: words("Client", "Kunde"),
					about: "Whose projects; may be left out when a project is given.",
				},
				project: { type: "ref", to: "projects.project", label: words("Project", "Projekt") },
				from: { ...date("From", "Von"), required: true },
				to: { ...date("Until", "Bis"), required: true },
			},
			reads: "time",
			undo: true,
			run: (tx, { input }) => billTime(tx, input),
		},
		issue: {
			label: words("Issue", "Festschreiben"),
			about: "Gives a draft the next number and makes it final. Nothing can be changed afterwards.",
			on: "invoice",
			approval: true,
			undo: false,
			run: async (tx, { id }) => {
				const invoice = (await tx.get("invoices.invoice", id))!;
				if (invoice.status !== "draft") throw new Refused(`Invoice ${invoice.number} is issued already.`);
				const sender = await senderOf(tx, "invoices.settings");
				await checkComplete(tx, invoice, sender);
				const number = await nextNumber(tx);
				await tx.update("invoices.invoice", id, {
					number,
					status: "issued",
					issued_at: tx.at,
					sender: JSON.stringify(sender),
				});
				return { entity: "invoices.invoice", id, note: `Issued as ${number}.` };
			},
		},
		mark_sent: {
			label: words("Mark as sent", "Als versendet markieren"),
			about: "Notes that an issued invoice was sent. It sends nothing itself.",
			on: "invoice",
			undo: true,
			run: moves(["issued"], "sent", "sent_at"),
		},
		mark_paid: {
			label: words("Mark as paid", "Als bezahlt markieren"),
			about: "Notes that the money for an invoice has come in.",
			on: "invoice",
			undo: true,
			run: moves(["issued", "sent"], "paid", "paid_at"),
		},
		cancel: {
			label: words("Cancel", "Stornieren"),
			about: "Takes an issued invoice back with a cancellation invoice under the next number. A draft is deleted instead.",
			on: "invoice",
			approval: true,
			undo: false,
			run: async (tx, { id }) => {
				const invoice = (await tx.get("invoices.invoice", id))!;
				if (invoice.status === "draft") throw new Refused("A draft isn't cancelled: delete it.");
				if (invoice.status === "cancelled") throw new Refused(`Invoice ${invoice.number} is cancelled already.`);
				if (invoice.corrects_id !== null)
					throw new Refused("A cancellation can't be cancelled. Write a new invoice.");
				const { id: _, ...values } = invoice;
				const sender = JSON.stringify(await senderOf(tx, "invoices.settings"));
				const number = await nextNumber(tx);
				const made = await tx.insert("invoices.invoice", {
					...values,
					number,
					title: `Storno ${invoice.number}`,
					status: "issued",
					date: tx.today,
					due_date: tx.today,
					corrects_id: id,
					issued_at: tx.at,
					sent_at: null,
					paid_at: null,
					sender,
				});
				// The usual texts are for invoices that ask for money.
				await tx.update("invoices.invoice", made, { introduction: null, final_notes: null });
				await copyBlocks(tx, { ...BLOCKS, id }, { ...BLOCKS, id: made });
				for (const block of await tx.all("invoices.block", { invoice_id: made }))
					if (counts(block))
						await tx.update("invoices.block", block.id, { cost_per_item: -Number(block.cost_per_item ?? 0) });
				await tx.update("invoices.invoice", id, { status: "cancelled" });
				// What a cancelled invoice billed can go on the next one.
				for (const block of await tx.all("invoices.block", { invoice_id: id }))
					for (const time of await tx.all("invoices.billed_time", { block_id: block.id }))
						await tx.remove("invoices.billed_time", time.id);
				return { entity: "invoices.invoice", id: made, note: `Cancelled by ${number}.` };
			},
		},
	},
};
