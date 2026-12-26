// Offers as the pages read and write them.

import type { Plain, PlainRow } from "../../../kit/define.ts";
import type { Query } from "../../../kit/shapes.ts";
import { nextOfferNumber, offersApp } from "../../../plugins/offers/app.ts";
import { allOf, differing, listChanges, ONLY, records, rounded, rowOf } from "../../platform/records.ts";

export type OfferStatus = "draft" | "ready" | "accepted";
export type OfferBillingType = "fixed_price" | "time_and_materials" | "retainer" | "recurring";
export type OfferBillingInterval = "monthly" | "quarterly" | "yearly";
export type OfferBlockType = "phase" | "headline" | "subheading" | "text" | "line_item";

/** Abrechnungsplan mode chosen on the accepted screen. */
export type OfferBillingPlanMode = "full_on_delivery" | "deposit_balance" | "milestones";

export interface OfferBillingMilestone {
	date: string | null;
	description: string;
	percent: number;
}

export interface OfferBillingPlan {
	milestones: OfferBillingMilestone[];
	mode: OfferBillingPlanMode;
}

export interface OfferListItem {
	accepted_at: string | null;
	allows_fixed_positions: boolean;
	approved_at: string | null;
	approved_by_name: string | null;
	billing_interval: OfferBillingInterval | null;
	billing_plan: OfferBillingPlan | null;
	billing_type: OfferBillingType;
	client_id: string | null;
	contract_file_path: string | null;
	contract_notes: string | null;
	contract_signed_at: string | null;
	created_at: string;
	created_by: string | null;
	currency: string;
	default_tax_rate: number;
	final_notes: string | null;
	id: string;
	internal_notes: string | null;
	introduction: string | null;
	lead_id: string | null;
	metadata_json: Record<string, unknown>;
	no_tax_reason: string | null;
	offer_date: string | null;
	offer_number: string;
	parent_offer_id: string | null;
	phase_index_pattern: string;
	phases_enabled: boolean;
	project_id: string | null;
	recipient_address: string | null;
	recipient_custom_info: string | null;
	recipient_email: string | null;
	recipient_name: string | null;
	reference: string | null;
	retainer_amount: number | null;
	scope_id: string;
	sent_at: string | null;
	settings_json: Record<string, unknown>;
	show_contact_email: boolean;
	show_contact_name: boolean;
	show_phase_index: boolean;
	show_phase_totals: boolean;
	show_tax_per_item: boolean;
	spillover_rules: string | null;
	status: OfferStatus;
	template_id: string | null;
	tenant_id: string;
	title: string;
	updated_at: string;
	usage_based: boolean;
	valid_until: string | null;
	version_number: number;
}

export interface OfferBlock {
	content_json: Record<string, unknown>;
	created_at: string;
	id: string;
	offer_id: string;
	order_index: number;
	scope_id: string;
	tenant_id: string;
	type: OfferBlockType;
	updated_at: string;
}

export interface OfferSettings {
	default_final_notes: string;
	default_intro: string;
	offer_id_offset: number;
	offer_id_postfix: string;
	offer_id_prefix: string;
	valid_until_days: number;
}

export interface OfferNumberAvailability {
	available: boolean;
}

export interface OfferNumberNext {
	offer_number: string;
}

export type OfferCreateInput = Omit<
	OfferListItem,
	| "id"
	| "tenant_id"
	| "scope_id"
	| "created_at"
	| "updated_at"
	| "template_id"
	| "sent_at"
	| "lead_id"
	| "accepted_at"
	| "approved_at"
	| "approved_by_name"
	| "billing_plan"
	| "contract_file_path"
	| "contract_notes"
	| "contract_signed_at"
	| "internal_notes"
	| "parent_offer_id"
	| "project_id"
	| "version_number"
> & {
	template_id?: string | null;
	lead_id?: string | null;
};
export type OfferUpdateInput = Partial<OfferCreateInput> & {
	accepted_at?: string | null;
	approved_at?: string | null;
	approved_by_name?: string | null;
	billing_plan?: OfferBillingPlan | null;
	contract_file_path?: string | null;
	contract_notes?: string | null;
	contract_signed_at?: string | null;
	internal_notes?: string | null;
	project_id?: string | null;
	sent_at?: string | null;
};

export interface OffersQueryParams {
	client_id?: string;
	page?: number;
	pageSize?: number;
	search?: string;
	sortBy?: "title" | "offer_number" | "status" | "offer_date" | "valid_until" | "created_at";
	sortOrder?: "asc" | "desc";
	status?: OfferStatus;
}

export interface OffersPaginatedResponse {
	data: OfferListItem[];
	page: number;
	pageSize: number;
	total: number;
}

/** The amounts, texts and marks of a block, as its record keeps them. */
const CONTENT = [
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

function offerOf(row: PlainRow): OfferListItem {
	return {
		...row,
		billing_plan: typeof row.billing_plan === "string" ? JSON.parse(row.billing_plan) : null,
		contract_file_path: null,
		created_by: null,
		lead_id: null,
		metadata_json: {},
		project_id: null,
		scope_id: "",
		settings_json: {},
		template_id: null,
		tenant_id: "",
	} as unknown as OfferListItem;
}

/** What of `patch` a person sets: a page sends whole offers back, with what the app itself counts and stamps. */
const SETTABLE = new Set(
	Object.entries(offersApp.entities.offer!.fields)
		.filter(([, field]) => field.by !== "app")
		.map(([name]) => name),
);

function valuesOf(patch: OfferUpdateInput): Record<string, Plain> {
	return Object.fromEntries(
		Object.entries(patch)
			.filter(([field, value]) => SETTABLE.has(field) && value !== undefined)
			.map(([field, value]) => [
				field,
				field === "billing_plan" && value !== null ? JSON.stringify(value) : (value as Plain),
			]),
	);
}

function blockOf(row: PlainRow): OfferBlock {
	const content = Object.fromEntries(CONTENT.filter((name) => row[name] !== null).map((name) => [name, row[name]]));
	return {
		content_json: content,
		created_at: String(row.created_at ?? ""),
		id: row.id,
		offer_id: String(row.offer_id),
		order_index: Number(row.order_index),
		scope_id: "",
		tenant_id: "",
		type: row.type as OfferBlockType,
		updated_at: String(row.updated_at ?? ""),
	};
}

export async function getOffers(params: OffersQueryParams = {}, signal?: AbortSignal) {
	const page = params.page ?? 1;
	const pageSize = params.pageSize ?? 25;
	const filter: Query["filter"] = [];
	if (params.status) filter.push({ field: "status", is: "equal", value: params.status });
	if (params.client_id) filter.push({ field: "client_id", is: "equal", value: params.client_id });
	const found = await records().find(
		{
			entity: "offer",
			filter,
			sort: { field: params.sortBy ?? "updated_at", down: params.sortOrder !== "asc" },
			limit: pageSize,
			offset: (page - 1) * pageSize,
			...(params.search?.trim() ? { search: params.search.trim() } : {}),
		},
		signal,
	);
	return {
		data: (found.rows as PlainRow[]).map(offerOf),
		page,
		pageSize,
		total: found.total,
	} satisfies OffersPaginatedResponse;
}

export const getOffer = async (id: string, signal?: AbortSignal) => offerOf(await rowOf("offer", id, signal));

export async function createOffer({ offer_number: _next, ...input }: OfferCreateInput) {
	const { ids } = await records().change([{ entity: "offer", set: valuesOf(input) }]);
	return getOffer(ids[0]!);
}

export async function updateOffer(id: string, patch: OfferUpdateInput) {
	const now = await rowOf("offer", id);
	const set = Object.fromEntries(
		Object.entries(valuesOf(patch)).filter(
			([field, value]) => (now[field] ?? null) !== (value === "" ? null : value),
		),
	);
	if (Object.keys(set).length > 0) await records().change([{ entity: "offer", id, set }]);
	return getOffer(id);
}

export async function deleteOffer(id: string) {
	await records().change([{ entity: "offer", id, remove: true }]);
	return { ok: true as const, id };
}

const blockRows = (id: string, signal?: AbortSignal) =>
	allOf({ entity: "block", filter: [{ field: "offer_id", is: "equal", value: id }] }, signal);

export const getOfferBlocks = async (id: string, signal?: AbortSignal) => (await blockRows(id, signal)).map(blockOf);

type DraftBlock = Pick<OfferBlock, "id" | "type" | "content_json" | "order_index">;

const blockRow = (offer_id: string, { id, type, content_json, order_index }: DraftBlock): PlainRow => ({
	id,
	offer_id,
	type,
	order_index,
	...Object.fromEntries(
		CONTENT.map((name) => {
			const value = (content_json[name] ?? null) as Plain;
			if (value === null || value === "")
				return [name, name === "is_phase" || name === "position_manual" ? false : null];
			return [name, name in PLACES ? rounded(value, PLACES[name]!) : value];
		}),
	),
});

export type OfferDraft = { readonly offer: OfferListItem; readonly blocks: readonly DraftBlock[] };

/** Saves what an offer became since `from`, as one change. False when it is the same. */
export async function saveOfferDraft(from: OfferDraft, to: OfferDraft): Promise<boolean> {
	const { id } = to.offer;
	const was = valuesOf(from.offer);
	const set = Object.fromEntries(
		Object.entries(valuesOf(to.offer)).filter(([field, value]) => (was[field] || null) !== (value || null)),
	);
	const changes = [
		...(Object.keys(set).length > 0 ? [{ entity: "offer", id, set }] : []),
		...listChanges(
			"block",
			from.blocks.map((block) => blockRow(id, block)),
			to.blocks.map((block) => blockRow(id, block)),
		),
	];
	if (changes.length > 0) await records().change(changes);
	return changes.length > 0;
}

export async function getOfferVersions(id: string, signal?: AbortSignal) {
	const offer = await rowOf("offer", id, signal);
	const first = String(offer.parent_offer_id ?? id);
	const later = await allOf(
		{ entity: "offer", filter: [{ field: "parent_offer_id", is: "equal", value: first }] },
		signal,
	);
	return [first === id ? offer : await rowOf("offer", first, signal), ...later]
		.map(offerOf)
		.sort((a, b) => b.version_number - a.version_number);
}

export const createOfferVersion = async (id: string) => getOffer((await records().act("new_version", id)).id);

export async function getOfferSettings(signal?: AbortSignal) {
	const row = await rowOf("settings", ONLY, signal);
	const text = (name: string) => String(row[name] ?? "");
	return {
		default_final_notes: text("default_final_notes"),
		default_intro: text("default_intro"),
		offer_id_offset: Number(row.offer_id_offset),
		offer_id_postfix: text("offer_id_postfix"),
		offer_id_prefix: text("offer_id_prefix"),
		valid_until_days: Number(row.valid_until_days),
	} satisfies OfferSettings;
}

export async function saveOfferSettings(from: OfferSettings, to: OfferSettings): Promise<boolean> {
	const set = differing({ ...from }, { ...to });
	if (Object.keys(set).length > 0) await records().change([{ entity: "settings", id: ONLY, set }]);
	return Object.keys(set).length > 0;
}

export async function checkOfferNumberAvailability(value: string, excludeId?: string) {
	const found = await records().find({
		entity: "offer",
		filter: [
			{ field: "offer_number", is: "equal", value },
			...(excludeId ? [{ field: "id", is: "not" as const, value: excludeId }] : []),
		],
		limit: 1,
	});
	return { available: found.total === 0 } satisfies OfferNumberAvailability;
}

export const downloadOfferPdf = async (id: string) => (await records().pdf("offer", id)).blob;

/** The number the next offer gets. */
export async function getNextOfferNumber() {
	const [settings, offers] = await Promise.all([rowOf("settings", ONLY), allOf({ entity: "offer" })]);
	return {
		offer_number: nextOfferNumber(
			settings,
			offers.map((offer) => String(offer.offer_number)),
			String(new Date().getFullYear()),
		),
	} satisfies OfferNumberNext;
}
