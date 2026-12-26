// The blocks an offer or an invoice is written in: headlines, texts and positions, in order. Both apps keep them alike,
// so the one block editor and the one agent guide fit both.

import { type EntityName, type Field, Refused, type Stored, type StoredRow, type Tx, words } from "../../kit/define.ts";
import { computeCommercialPositions } from "../../ui/commercial-editor/commercial-core/engine/positions.ts";
import type {
	CommercialBlock,
	CommercialBlockContent,
} from "../../ui/commercial-editor/commercial-core/types/blocks.ts";
import { totals } from "./index.ts";

const text = (en: string, de: string) => ({ type: "text", label: words(en, de) }) as const;
const yes = (en: string, de: string, start: 0 | 1 = 0) =>
	({ type: "bool", label: words(en, de), start }) as const satisfies Field;

export const BLOCKS_ABOUT =
	"The document's body, in the order of order_index. line_item: a position with title, content, amount, unit, " +
	"cost_per_item (net, per unit) and tax (percent). headline: a section with a title; with is_phase it starts a phase, which " +
	"everything after it belongs to, up to the next one. text: a paragraph in content. content is simple HTML. " +
	"parent_id is only for a position that is part of another position.";

/** The fields of a block besides the document it belongs to. */
export const BLOCK_FIELDS = {
	type: {
		type: "choice",
		label: words("Kind", "Art"),
		start: "line_item",
		required: true,
		options: {
			line_item: words("Position", "Position"),
			headline: words("Headline", "Überschrift"),
			subheading: words("Subheading", "Zwischenüberschrift"),
			text: words("Text", "Text"),
		},
	},
	order_index: { type: "decimal", decimals: 0, label: words("Order", "Reihenfolge"), start: 0, required: true },
	title: { ...text("Title", "Titel"), max: 1_000 },
	content: { ...text("Text", "Text"), long: true },
	amount: { type: "decimal", decimals: 3, label: words("Quantity", "Menge") },
	unit: text("Unit", "Einheit"),
	cost_per_item: { type: "decimal", decimals: 2, unit: "money", label: words("Price", "Einzelpreis") },
	tax: { type: "decimal", decimals: 2, unit: "percent", label: words("VAT", "USt.") },
	line_item_subtype: {
		type: "choice",
		label: words("Kind of position", "Art der Position"),
		options: {
			position: words("Position", "Position"),
			headline: words("Headline", "Überschrift"),
			text: words("Text", "Text"),
			page_break: words("Page break", "Seitenumbruch"),
		},
	},
	parent_id: text("Below", "Unterhalb von"),
	position: text("Position number", "Positionsnummer"),
	position_manual: yes("Own position number", "Eigene Positionsnummer"),
	is_phase: yes("Phase", "Phase"),
	billing_type: text("Billing", "Abrechnung"),
	timeframe_from: text("From", "Von"),
	timeframe_until: text("Until", "Bis"),
} as const satisfies Record<string, Field>;

/** What a new block starts with: the place after the last one, and a position's tax, unit and quantity. */
export const blockStart =
	(block: EntityName, document: EntityName, field: string) =>
	async (tx: Tx, values: Readonly<Record<string, Stored>>): Promise<Record<string, Stored>> => {
		const id = String(values[field]);
		const last = Math.max(-1, ...(await tx.all(block, { [field]: id })).map((one) => Number(one.order_index)));
		const order_index = values.order_index ?? last + 1;
		const position =
			(values.type ?? "line_item") === "line_item" && (values.line_item_subtype ?? "position") === "position";
		if (!position) return { order_index };
		return {
			order_index,
			amount: values.amount ?? 1_000,
			unit: values.unit ?? "h",
			cost_per_item: values.cost_per_item ?? 0,
			tax: values.tax ?? (await tx.get(document, id))?.default_tax_rate ?? null,
		};
	};

/** How a document shows its phases and taxes. */
export const SHOWN_FIELDS = {
	phases_enabled: yes("With phases", "Mit Phasen", 1),
	show_phase_index: yes("Number the phases", "Phasen nummerieren", 1),
	phase_index_pattern: { ...text("Pattern of phase numbers", "Muster der Phasennummern"), start: "1." },
	show_phase_totals: yes("Totals per phase", "Summen je Phase"),
	show_tax_per_item: yes("VAT per position", "USt. je Position"),
} as const satisfies Record<string, Field>;

/** What a document's positions were taxed at when it was last counted: its rate, or `each` at its own. */
export const TAXED_AS = {
	taxed_as: { ...text("Taxed as", "Versteuert als"), by: "app", derived: true, hidden: true },
} as const satisfies Record<string, Field>;

/** What a document comes to, counted from its blocks and never typed. */
export const TOTAL_FIELDS = {
	net: { type: "decimal", decimals: 2, unit: "money", label: words("Net", "Netto"), by: "app", derived: true },
	tax: { type: "decimal", decimals: 2, unit: "money", label: words("VAT", "USt."), by: "app", derived: true },
	gross: { type: "decimal", decimals: 2, unit: "money", label: words("Total", "Gesamt"), by: "app", derived: true },
} as const satisfies Record<string, Field>;

/** Whether a block is a position that counts. */
export const counts = (block: StoredRow): boolean =>
	block.type === "line_item" && (block.line_item_subtype === null || block.line_item_subtype === "position");

/** Refuses a position below something that is no position of the same document: no page would show it. */
export function checkBlocks(blocks: readonly StoredRow[]): void {
	const positions = new Set(blocks.filter(({ type }) => type === "line_item").map(({ id }) => id));
	const lost = blocks.find(({ parent_id }) => parent_id !== null && !positions.has(String(parent_id)));
	if (lost !== undefined)
		throw new Refused(
			`"parent_id" of block ${lost.id} is no position of this document. A phase needs none: it holds what follows it.`,
		);
}

/** Numbers the positions of a document (1.1, 1.2, 1.2.1), leaving the numbers a person wrote. */
export async function numberBlocks(tx: Tx, entity: EntityName, blocks: readonly StoredRow[]): Promise<void> {
	const ordered = [...blocks].sort((a, b) => Number(a.order_index) - Number(b.order_index));
	const numbered: CommercialBlock[] = computeCommercialPositions(
		ordered.map((row) => ({
			id: row.id,
			type: String(row.type),
			order_index: Number(row.order_index),
			content: {
				...row,
				is_phase: row.is_phase === 1,
				position_manual: row.position_manual === 1,
			} as unknown as CommercialBlockContent,
		})),
		{ respectManualPositions: true },
	);
	for (const [at, { id, content }] of numbered.entries()) {
		const position = content.position ?? null;
		if (position !== ordered[at]!.position) await tx.update(entity, id, { position });
	}
}

/** How a document taxes its positions: each at its own rate, or all at the document's. */
export type Usual = { readonly rate: number; readonly perItem: boolean };

export const taxOf = (block: StoredRow, { rate, perItem }: Usual): number =>
	perItem ? Number(block.tax ?? rate) : rate;

export const usualOf = (document: StoredRow): Usual => ({
	rate: Number(document.default_tax_rate ?? 0),
	perItem: document.show_tax_per_item === 1,
});

/**
 * Keeps the positions' own rates and the document's in step, so that no rate counts without being shown: a position given
 * another rate shows VAT per position, a new rate of the document goes to its positions, and hiding VAT per position puts
 * all of them on the document's rate. Answers the document's fields to change.
 */
export async function settleTaxes(
	tx: Tx,
	entity: EntityName,
	document: StoredRow,
	blocks: readonly StoredRow[],
): Promise<{ readonly taxed_as: string; readonly show_tax_per_item: 0 | 1 }> {
	const each = { taxed_as: "each", show_tax_per_item: 1 } as const;
	if (document.show_tax_per_item === 1) return each;
	const { rate } = usualOf(document);
	const was = document.taxed_as;
	const others = blocks.filter((block) => counts(block) && Number(block.tax ?? rate) !== rate);
	const follow = was === "each" ? others : others.filter(({ tax }) => String(tax) === was && was !== String(rate));
	if (follow.length < others.length) return each;
	for (const { id } of follow) await tx.update(entity, id, { tax: rate });
	return { taxed_as: String(rate), show_tax_per_item: 0 };
}

export const totalsOf = (blocks: readonly StoredRow[], usual: Usual) =>
	totals(
		blocks.filter(counts).map((block) => ({
			quantity: Number(block.amount ?? 0),
			price: Number(block.cost_per_item ?? 0),
			discount: 0,
			tax: taxOf(block, usual),
		})),
	);

/** Copies the blocks of one document to another, positions below others staying below their copies. */
export async function copyBlocks(
	tx: Tx,
	from: { readonly entity: EntityName; readonly field: string; readonly id: string },
	to: { readonly entity: EntityName; readonly field: string; readonly id: string },
): Promise<void> {
	const rows = await tx.all(from.entity, { [from.field]: from.id });
	const copies = new Map<string, string>();
	const fields = Object.keys(BLOCK_FIELDS).filter((name) => name !== "parent_id");
	for (const row of rows) {
		const values = Object.fromEntries(fields.map((name) => [name, row[name] ?? null]));
		copies.set(row.id, await tx.insert(to.entity, { ...values, [to.field]: to.id }));
	}
	for (const row of rows) {
		const parent = row.parent_id === null ? undefined : copies.get(String(row.parent_id));
		if (parent !== undefined) await tx.update(to.entity, copies.get(row.id)!, { parent_id: parent });
	}
}

/** The number after the highest of `used`: `ang-2027-1000`, `{year}` in the prefix being this year. */
export function numberAfter(
	settings: { readonly [field: string]: unknown },
	fields: { readonly prefix: string; readonly offset: string; readonly postfix: string },
	used: readonly string[],
	year: string,
): string {
	const prefix = String(settings[fields.prefix] ?? "").replaceAll("{year}", year);
	const postfix = String(settings[fields.postfix] ?? "");
	const counts = used
		.filter((number) => number.startsWith(prefix) && number.endsWith(postfix))
		.map((number) => number.slice(prefix.length, number.length - postfix.length))
		.filter((digits) => /^\d{1,12}$/.test(digits))
		.map(Number);
	return `${prefix}${Math.max(Number(settings[fields.offset] ?? 1) - 1, ...counts) + 1}${postfix}`;
}

/** What a contact is written to with: copied into the document, which keeps it when the contact changes. */
export function recipientOf(contact: StoredRow): { name: string; address: string; email: string | null } {
	const place = [contact.address_zip, contact.address_city].filter(Boolean).join(" ");
	return {
		name: String(contact.display_name ?? ""),
		address: [contact.address_street, contact.address_info, place, contact.address_country]
			.filter(Boolean)
			.join("\n"),
		email: contact.email === null || contact.email === undefined ? null : String(contact.email),
	};
}
