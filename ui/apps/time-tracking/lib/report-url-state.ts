import type { ReportGroupBy, SavedTimeReportFilters } from "../api.ts";
import { clampTableBreak, defaultTableBreak } from "./report-table-break.ts";
import {
	DATE_PRESET_IDS,
	type DatePresetId,
	DEFAULT_GROUP_BY,
	MAX_REPORT_GROUP_BY,
	REPORT_GROUP_BY_OPTIONS,
	resolveDatePreset,
} from "./report-time-presets.ts";

export const REPORT_TYPES = ["aggregations", "entries"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export interface ReportBuilderState {
	client_name_contains: string;
	client_names: string[];
	date_from: string;
	date_preset: DatePresetId;
	date_to: string;
	disciplines: string[];
	group_by: ReportGroupBy[];
	/** Free-text note on the report itself. Persisted on the saved report row,
	 *  deliberately NOT in the URL — prose would bloat every navigation. */
	notes: string;
	notes_contains: string;
	phase_ids: string[];
	project_ids: string[];
	project_name_contains: string;
	/** Contacts row used as Empfänger. Independent of the client data filter. */
	recipient_client_id: string | null;
	/** Extra line under the recipient (reference, project number, …). Not in URL. */
	recipient_custom_info: string;
	/** aggregations = nested hours; entries = each time-entry line. */
	report_type: ReportType;
	/** Print the linked client as the letterhead recipient. */
	show_client_as_recipient: boolean;
	/** Print company name / logo / address from the company profile. */
	show_company_letterhead: boolean;
	show_contact_email: boolean;
	show_contact_name: boolean;
	/** When report_type is entries — show entry notes under each line. */
	show_description: boolean;
	/** When report_type is aggregations — show LLM description summaries under rows. */
	show_description_summary: boolean;
	/**
	 * Parent dimension that starts a Heading → Table → Summary block.
	 * Last group_by is always the table column; never a break target.
	 * `null` = nested headings only (no per-section summary footers).
	 */
	table_break: ReportGroupBy | null;
	task_ids: string[];
	title: string;
	user_ids: string[];
}

/** Filter fields holding a free-text pattern rather than an id list. */
export const REPORT_PATTERN_FIELDS = ["project_name_contains", "client_name_contains", "notes_contains"] as const;

export type ReportPatternField = (typeof REPORT_PATTERN_FIELDS)[number];

/** Filter fields holding a list of selected ids/names. */
export const REPORT_LIST_FIELDS = [
	"client_names",
	"project_ids",
	"phase_ids",
	"task_ids",
	"user_ids",
	"disciplines",
] as const;

export type ReportListField = (typeof REPORT_LIST_FIELDS)[number];

export type ReportFilterField = ReportListField | ReportPatternField;

function parseCsv(value: string | null): string[] {
	if (!value?.trim()) {
		return [];
	}
	return value
		.split(",")
		.map((part) => part.trim())
		.filter(Boolean);
}

function isGroupBy(value: string): value is ReportGroupBy {
	return (REPORT_GROUP_BY_OPTIONS as string[]).includes(value);
}

/**
 * The picker caps nesting at MAX_REPORT_GROUP_BY, but a hand-edited URL or a
 * report saved before the cap existed can still carry more — clamp on the way in
 * so the extra dimensions can't render as rows the user is unable to act on.
 */
function clampGroupBy(dimensions: ReportGroupBy[]): ReportGroupBy[] {
	return dimensions.slice(0, MAX_REPORT_GROUP_BY);
}

function isPreset(value: string | null): value is DatePresetId {
	return value != null && (DATE_PRESET_IDS as string[]).includes(value);
}

function isReportType(value: string | null): value is ReportType {
	return value != null && (REPORT_TYPES as readonly string[]).includes(value);
}

function parseBoolParam(value: string | null, fallback: boolean): boolean {
	if (value == null) {
		return fallback;
	}
	return value === "1" || value === "true";
}

function parseOptionalId(value: string | null): string | null {
	const trimmed = value?.trim();
	return trimmed ? trimmed : null;
}

export function createDefaultReportState(now = new Date()): ReportBuilderState {
	const range = resolveDatePreset("month", now);
	return {
		title: "",
		date_preset: "month",
		date_from: range.date_from,
		date_to: range.date_to,
		group_by: [...DEFAULT_GROUP_BY],
		table_break: defaultTableBreak(DEFAULT_GROUP_BY),
		notes: "",
		report_type: "aggregations",
		recipient_client_id: null,
		recipient_custom_info: "",
		show_client_as_recipient: true,
		show_company_letterhead: true,
		show_contact_email: true,
		show_contact_name: true,
		show_description: true,
		show_description_summary: false,
		client_names: [],
		project_ids: [],
		phase_ids: [],
		task_ids: [],
		user_ids: [],
		disciplines: [],
		notes_contains: "",
		project_name_contains: "",
		client_name_contains: "",
	};
}

export function reportStateFromSearchParams(params: URLSearchParams): ReportBuilderState {
	const base = createDefaultReportState();
	const preset = isPreset(params.get("preset")) ? (params.get("preset") as DatePresetId) : base.date_preset;
	const groupBy = clampGroupBy(
		(() => {
			const parsed = parseCsv(params.get("group_by")).filter(isGroupBy);
			return parsed.length > 0 ? parsed : base.group_by;
		})(),
	);
	const breakParam = params.get("table_break");
	const dateFrom = params.get("date_from");
	const dateTo = params.get("date_to");
	const range =
		preset === "custom" && dateFrom && dateTo ? { date_from: dateFrom, date_to: dateTo } : resolveDatePreset(preset);
	const reportType = isReportType(params.get("report_type"))
		? (params.get("report_type") as ReportType)
		: base.report_type;
	const breakOpts = reportType === "entries" ? { leafIsImplicit: true } : undefined;

	return {
		title: params.get("title") ?? "",
		// Not read from the URL by design (see ReportBuilderState.notes) — the
		// saved report is the only source, so an unsaved draft starts empty.
		notes: base.notes,
		date_preset: preset,
		date_from: range.date_from,
		date_to: range.date_to,
		group_by: groupBy,
		table_break:
			breakParam === "none"
				? null
				: clampTableBreak(
						groupBy,
						breakParam && isGroupBy(breakParam) ? breakParam : defaultTableBreak(groupBy, breakOpts),
						breakOpts,
					),
		report_type: reportType,
		recipient_client_id: parseOptionalId(params.get("recipient_client_id")),
		recipient_custom_info: base.recipient_custom_info,
		show_client_as_recipient: parseBoolParam(params.get("show_client_as_recipient"), base.show_client_as_recipient),
		show_company_letterhead: parseBoolParam(params.get("show_company_letterhead"), base.show_company_letterhead),
		show_contact_email: parseBoolParam(params.get("show_contact_email"), base.show_contact_email),
		show_contact_name: parseBoolParam(params.get("show_contact_name"), base.show_contact_name),
		show_description: parseBoolParam(params.get("show_description"), base.show_description),
		show_description_summary: parseBoolParam(params.get("show_description_summary"), base.show_description_summary),
		client_names: parseCsv(params.get("client_names")),
		project_ids: parseCsv(params.get("project_ids")),
		phase_ids: parseCsv(params.get("phase_ids")),
		task_ids: parseCsv(params.get("task_ids")),
		user_ids: parseCsv(params.get("user_ids")),
		disciplines: parseCsv(params.get("disciplines")),
		notes_contains: params.get("notes_contains") ?? "",
		project_name_contains: params.get("project_name_contains") ?? "",
		client_name_contains: params.get("client_name_contains") ?? "",
	};
}

export function reportStateToSearchParams(state: ReportBuilderState): URLSearchParams {
	const params = new URLSearchParams();
	if (state.title.trim()) {
		params.set("title", state.title.trim());
	}
	params.set("preset", state.date_preset);
	if (state.date_preset === "custom") {
		params.set("date_from", state.date_from);
		params.set("date_to", state.date_to);
	}
	params.set("group_by", state.group_by.join(","));
	const breakOpts = state.report_type === "entries" ? { leafIsImplicit: true } : undefined;
	if (
		state.table_break == null &&
		(state.report_type === "entries" ? state.group_by.length >= 1 : state.group_by.length >= 2)
	) {
		params.set("table_break", "none");
	} else if (state.table_break && state.table_break !== defaultTableBreak(state.group_by, breakOpts)) {
		params.set("table_break", state.table_break);
	}
	if (state.report_type !== "aggregations") {
		params.set("report_type", state.report_type);
	}
	if (state.recipient_client_id) {
		params.set("recipient_client_id", state.recipient_client_id);
	}
	if (!state.show_client_as_recipient) {
		params.set("show_client_as_recipient", "0");
	}
	if (!state.show_company_letterhead) {
		params.set("show_company_letterhead", "0");
	}
	if (!state.show_contact_email) {
		params.set("show_contact_email", "0");
	}
	if (!state.show_contact_name) {
		params.set("show_contact_name", "0");
	}
	if (!state.show_description) {
		params.set("show_description", "0");
	}
	if (state.show_description_summary) {
		params.set("show_description_summary", "1");
	}
	if (state.client_names.length) {
		params.set("client_names", state.client_names.join(","));
	}
	if (state.project_ids.length) {
		params.set("project_ids", state.project_ids.join(","));
	}
	if (state.phase_ids.length) {
		params.set("phase_ids", state.phase_ids.join(","));
	}
	if (state.task_ids.length) {
		params.set("task_ids", state.task_ids.join(","));
	}
	if (state.user_ids.length) {
		params.set("user_ids", state.user_ids.join(","));
	}
	if (state.disciplines.length) {
		params.set("disciplines", state.disciplines.join(","));
	}
	for (const field of REPORT_PATTERN_FIELDS) {
		const value = state[field].trim();
		if (value) {
			params.set(field, value);
		}
	}
	return params;
}

export function reportStateFromSavedFilters(
	filters: SavedTimeReportFilters,
	groupBy: ReportGroupBy[],
	title: string,
	notes: string,
): ReportBuilderState {
	const base = createDefaultReportState();
	const preset = isPreset(filters.date_preset ?? null)
		? (filters.date_preset as DatePresetId)
		: filters.date_from && filters.date_to
			? "custom"
			: base.date_preset;
	const range =
		preset === "custom" && filters.date_from && filters.date_to
			? { date_from: filters.date_from, date_to: filters.date_to }
			: resolveDatePreset(preset);

	const resolvedGroupBy = clampGroupBy(groupBy.length > 0 ? groupBy : base.group_by);
	const savedBreak = filters.table_break;
	const reportType = isReportType(filters.report_type ?? null)
		? (filters.report_type as ReportType)
		: base.report_type;
	const breakOpts = reportType === "entries" ? { leafIsImplicit: true } : undefined;
	return {
		title,
		notes,
		date_preset: preset,
		date_from: range.date_from,
		date_to: range.date_to,
		group_by: resolvedGroupBy,
		table_break:
			savedBreak === null
				? null
				: clampTableBreak(
						resolvedGroupBy,
						typeof savedBreak === "string" && isGroupBy(savedBreak)
							? savedBreak
							: defaultTableBreak(resolvedGroupBy, breakOpts),
						breakOpts,
					),
		report_type: reportType,
		recipient_client_id: filters.recipient_client_id?.trim() ? filters.recipient_client_id : null,
		recipient_custom_info: filters.recipient_custom_info ?? "",
		show_client_as_recipient: filters.show_client_as_recipient ?? base.show_client_as_recipient,
		show_company_letterhead: filters.show_company_letterhead ?? base.show_company_letterhead,
		show_contact_email: filters.show_contact_email ?? base.show_contact_email,
		show_contact_name: filters.show_contact_name ?? base.show_contact_name,
		show_description: filters.show_description ?? base.show_description,
		show_description_summary: filters.show_description_summary ?? base.show_description_summary,
		client_names: filters.client_names ?? [],
		project_ids: filters.project_ids ?? [],
		phase_ids: filters.phase_ids ?? [],
		task_ids: filters.task_ids ?? [],
		user_ids: filters.user_ids ?? [],
		disciplines: filters.disciplines ?? [],
		notes_contains: filters.notes_contains ?? "",
		project_name_contains: filters.project_name_contains ?? "",
		client_name_contains: filters.client_name_contains ?? "",
	};
}

export function reportStateToSavedFilters(state: ReportBuilderState): SavedTimeReportFilters {
	return {
		date_preset: state.date_preset,
		date_from: state.date_from,
		date_to: state.date_to,
		report_type: state.report_type,
		recipient_client_id: state.recipient_client_id,
		recipient_custom_info: state.recipient_custom_info.trim() || undefined,
		show_client_as_recipient: state.show_client_as_recipient,
		show_company_letterhead: state.show_company_letterhead,
		show_contact_email: state.show_contact_email,
		show_contact_name: state.show_contact_name,
		show_description: state.show_description,
		show_description_summary: state.show_description_summary,
		table_break: state.table_break,
		client_names: state.client_names.length ? state.client_names : undefined,
		project_ids: state.project_ids.length ? state.project_ids : undefined,
		phase_ids: state.phase_ids.length ? state.phase_ids : undefined,
		task_ids: state.task_ids.length ? state.task_ids : undefined,
		user_ids: state.user_ids.length ? state.user_ids : undefined,
		disciplines: state.disciplines.length ? state.disciplines : undefined,
		notes_contains: state.notes_contains.trim() || undefined,
		project_name_contains: state.project_name_contains.trim() || undefined,
		client_name_contains: state.client_name_contains.trim() || undefined,
	};
}

/** A filter is "active" when it actually narrows the result set. */
export function isFilterActive(state: ReportBuilderState, field: ReportFilterField): boolean {
	const value = state[field];
	return Array.isArray(value) ? value.length > 0 : value.trim().length > 0;
}

export function clearFilter(state: ReportBuilderState, field: ReportFilterField): ReportBuilderState {
	return (REPORT_PATTERN_FIELDS as readonly string[]).includes(field)
		? { ...state, [field]: "" }
		: { ...state, [field]: [] };
}
