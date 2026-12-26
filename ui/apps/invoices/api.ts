// The invoices as their pages read and write them.

import type { Plain, PlainRow } from "../../../kit/define.ts";
import { invoicesApp } from "../../../plugins/invoices/app.ts";
import { allOf, differing, listChanges, ONLY, records, rounded, rowOf, settable } from "../../platform/records.ts";

export type InvoiceStatus = "draft" | "issued" | "sent" | "paid" | "cancelled";

export interface InvoiceListItem {
	clientId?: string | null;
	/** What the lists say it is about. */
	content?: string;
	createdAt: string;
	currency?: string;
	date: string;
	defaultTaxRate?: number;
	dueDate: string;
	finalNotes?: string | null;
	id: string;
	introduction?: string | null;
	issuedAt?: string | null;
	noTaxReason?: string | null;
	/** Empty until it is issued. */
	number: string;
	phaseIndexPattern?: string;
	phasesEnabled?: boolean;
	recipientSnapshot?: {
		displayName: string;
		email?: string;
		vatId?: string;
		address: {
			street: string;
			postalCode: string;
			city: string;
			country: string;
		};
	};
	reference?: string | null;
	servicePeriod?: string | null;
	showPhaseIndex?: boolean;
	showPhaseTotals?: boolean;
	showTaxPerItem?: boolean;
	status: InvoiceStatus;
	sumBrutto: number;
	sumNetto: number;
	tax: number;
	title?: string | null;
}

export type InvoiceBlockType = "phase" | "headline" | "subheading" | "text" | "line_item";

export interface InvoiceBlock {
	content_json: Record<string, unknown>;
	id: string;
	order_index: number;
	type: InvoiceBlockType;
}

export interface InvoiceSettings {
	default_final_notes: string;
	default_intro: string;
	due_in_days: number;
	invoice_id_offset: number;
	invoice_id_postfix: string;
	invoice_id_prefix: string;
}

/** What a page calls a field, and what the records do. */
const FIELDS = {
	clientId: "client_id",
	currency: "currency",
	date: "date",
	defaultTaxRate: "default_tax_rate",
	dueDate: "due_date",
	finalNotes: "final_notes",
	introduction: "introduction",
	noTaxReason: "no_tax_reason",
	phaseIndexPattern: "phase_index_pattern",
	phasesEnabled: "phases_enabled",
	reference: "reference",
	servicePeriod: "service_period",
	showPhaseIndex: "show_phase_index",
	showPhaseTotals: "show_phase_totals",
	showTaxPerItem: "show_tax_per_item",
	title: "title",
} as const satisfies Partial<Record<keyof InvoiceListItem, string>>;

export type InvoiceCreateInput = Pick<InvoiceListItem, "clientId" | "title"> & {
	/** The recipient's fields, typed in where no contact is chosen. */
	readonly recipient: Readonly<Record<string, Plain>>;
};

const BLOCK_CONTENT = [
	"title",
	"content",
	"amount",
	"unit",
	"cost_per_item",
	"tax",
	"line_item_subtype",
	"parent_id",
	"position",
	"position_manual",
	"is_phase",
	"billing_type",
	"timeframe_from",
	"timeframe_until",
] as const;
const PLACES: Readonly<Record<string, number>> = { amount: 3, cost_per_item: 2, tax: 2 };

function invoiceOf(row: PlainRow): InvoiceListItem {
	const text = (name: string) => String(row[name] ?? "");
	return {
		...Object.fromEntries(Object.entries(FIELDS).map(([name, field]) => [name, row[field] ?? null])),
		id: row.id,
		content: text("title"),
		createdAt: text("created_at"),
		date: text("date"),
		dueDate: text("due_date"),
		issuedAt: (row.issued_at as string | null) ?? null,
		number: text("number"),
		status: row.status as InvoiceStatus,
		sumNetto: Number(row.net ?? 0),
		tax: Number(row.tax ?? 0),
		sumBrutto: Number(row.gross ?? 0),
		...(RECIPIENT_FIELDS.some((field) => row[field])
			? {
					recipientSnapshot: {
						displayName: text("recipient_name"),
						email: text("recipient_email"),
						vatId: text("recipient_vat_id"),
						address: {
							street: text("recipient_street"),
							postalCode: text("recipient_zip"),
							city: text("recipient_city"),
							country: text("recipient_country"),
						},
					},
				}
			: {}),
	} as InvoiceListItem;
}

const RECIPIENT_FIELDS = Object.keys(invoicesApp.entities.invoice!.fields).filter((name) =>
	/^recipient_(?!of)/.test(name),
);

const valuesOf = (invoice: Partial<InvoiceListItem>): Record<string, Plain> =>
	settable(
		invoicesApp.entities.invoice!,
		Object.fromEntries(
			Object.entries(FIELDS)
				.filter(([name]) => name in invoice)
				.map(([name, field]) => [field, invoice[name as keyof typeof FIELDS] ?? null]),
		),
	);

export const getInvoices = async (signal?: AbortSignal) => (await allOf({ entity: "invoice" }, signal)).map(invoiceOf);

export const getInvoice = async (id: string, signal?: AbortSignal) => invoiceOf(await rowOf("invoice", id, signal));

export async function createInvoice({ recipient, ...input }: InvoiceCreateInput) {
	const { ids } = await records().change([{ entity: "invoice", set: { ...valuesOf(input), ...recipient } }]);
	return getInvoice(ids[0]!);
}

export async function deleteInvoice(id: string): Promise<void> {
	await records().change([{ entity: "invoice", id, remove: true }]);
}

export async function getInvoiceBlocks(id: string, signal?: AbortSignal): Promise<InvoiceBlock[]> {
	const rows = await allOf({ entity: "block", filter: [{ field: "invoice_id", is: "equal", value: id }] }, signal);
	return rows.map((row) => ({
		id: row.id,
		type: row.type as InvoiceBlockType,
		order_index: Number(row.order_index),
		content_json: Object.fromEntries(
			BLOCK_CONTENT.filter((name) => row[name] !== null).map((name) => [name, row[name]]),
		),
	}));
}

const blockRow = (invoice_id: string, { id, type, content_json, order_index }: InvoiceBlock): PlainRow => ({
	id,
	invoice_id,
	type,
	order_index,
	...Object.fromEntries(
		BLOCK_CONTENT.map((name) => {
			const value = (content_json[name] ?? null) as Plain;
			if (value === null || value === "")
				return [name, name === "is_phase" || name === "position_manual" ? false : null];
			return [name, name in PLACES ? rounded(value, PLACES[name]!) : value];
		}),
	),
});

export type InvoiceDraft = { readonly invoice: InvoiceListItem; readonly blocks: readonly InvoiceBlock[] };

/** Saves what an invoice became since `from`, as one change. False when it is the same. */
export async function saveInvoiceDraft(from: InvoiceDraft, to: InvoiceDraft): Promise<boolean> {
	const { id } = to.invoice;
	const set = differing(valuesOf(from.invoice), valuesOf(to.invoice));
	const changes = [
		...(Object.keys(set).length > 0 ? [{ entity: "invoice", id, set }] : []),
		...listChanges(
			"block",
			from.blocks.map((block) => blockRow(id, block)),
			to.blocks.map((block) => blockRow(id, block)),
		),
	];
	if (changes.length > 0) await records().change(changes);
	return changes.length > 0;
}

export async function getInvoiceSettings(signal?: AbortSignal): Promise<InvoiceSettings> {
	const row = await rowOf("settings", ONLY, signal);
	const text = (name: string) => String(row[name] ?? "");
	return {
		default_final_notes: text("default_final_notes"),
		default_intro: text("default_intro"),
		due_in_days: Number(row.due_in_days),
		invoice_id_offset: Number(row.invoice_id_offset),
		invoice_id_postfix: text("invoice_id_postfix"),
		invoice_id_prefix: text("invoice_id_prefix"),
	};
}

export async function saveInvoiceSettings(from: InvoiceSettings, to: InvoiceSettings): Promise<boolean> {
	const set = differing({ ...from }, { ...to });
	if (Object.keys(set).length > 0) await records().change([{ entity: "settings", id: ONLY, set }]);
	return Object.keys(set).length > 0;
}

export const issueInvoice = async (id: string) => getInvoice((await records().act("issue", id)).id);

export const markInvoice = async (id: string, as: "sent" | "paid") =>
	getInvoice((await records().act(as === "sent" ? "mark_sent" : "mark_paid", id)).id);

/** Takes an issued invoice back; the invoice that does it. */
export const cancelInvoice = async (id: string) => getInvoice((await records().act("cancel", id)).id);

export const fetchInvoicePdf = (id: string) => records().pdf("invoice", id);

export async function downloadInvoicePdf(id: string): Promise<void> {
	const { blob, name } = await fetchInvoicePdf(id);
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = name;
	document.body.append(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 100);
}
