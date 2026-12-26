// Time as the pages read and write it: the entries of a person's week with the lines they stand in, and the reports.

import { addDays, format, parseISO } from "date-fns";
import type { Plain, PlainRow } from "../../../kit/define.ts";
import type { Query, Wanted } from "../../../kit/shapes.ts";
import { CLOSED } from "../../../logic/tasks.ts";
import { timeApp } from "../../../plugins/time/app.ts";
import { isEditable } from "../../platform/editable.tsx";
import { language } from "../../platform/i18n.ts";
import { allOf, isThere, me, people, records, rowOf, settable, writable } from "../../platform/records.ts";
import { normalizeDiscipline } from "./lib/discipline.ts";
import { monthGroupKey, quarterGroupKey, weekGroupKey } from "./lib/period-group-keys.ts";
import { serializeReportGroupKey } from "./lib/report-group-key.ts";
import type { ReportRecipientContact } from "./lib/report-letterhead.ts";
import { shouldShowTrackingRow } from "./lib/row-week-visibility.ts";

/** What time is spent on, as entries and lines keep it. */
export interface TimeTarget {
	discipline?: string | null;
	manual_phase_title?: string | null;
	manual_project_title?: string | null;
	manual_task_title?: string | null;
	phase_id?: string | null;
	project_id?: string | null;
	task_id?: string | null;
}

/** A line of the week table. */
export interface TrackingRow {
	client_name: string;
	discipline?: string;
	/** Says person, week and target (`rowIdOf`); `task-<id>`: an assigned task without time yet. */
	id: string;
	manual_phase_title?: string | null;
	manual_project_title?: string | null;
	manual_task_title?: string | null;
	phase_id?: string | null;
	phase_title?: string;
	planned_hours: number;
	project_id?: string | null;
	project_title: string;
	task_id?: string | null;
	task_title?: string;
	type: "project" | "phase" | "task";
}

export interface TimeEntry extends TimeTarget {
	billable: boolean;
	/** On an invoice: its hours, day and project stay as they are. */
	billed: boolean;
	date: string;
	hours: number;
	id: string;
	notes: string | null;
	start_time?: string | null;
	timesheet_row_id: string;
	/** A person's id in Pi, or a contact's. */
	user_id: string;
}

export interface TimesheetRow extends TimeTarget {
	id: string;
}

export interface TimeTrackingContext {
	current_user: { full_name: string; id: string };
	/** Whether time can become an invoice here. */
	bills: boolean;
	projects_available: boolean;
	tasks_available: boolean;
	/** Whether the person may log time at all. */
	writes: boolean;
}

export interface ProjectOption {
	client_id: string | null;
	client_name: string | null;
	id: string;
	title: string;
}

export interface Option {
	id: string;
	title: string;
}

export interface TeamMemberOption {
	full_name: string;
	id: string;
}

/** The group of tasks without a project. */
export const STANDALONE_TASKS = "standalone_tasks";

const textOf = (value: Plain | undefined): string | null => (value ? String(value) : null);
const hoursOf = (rows: readonly { readonly hours: number }[]): number =>
	Math.round(rows.reduce((sum, { hours }) => sum + hours * 100, 0)) / 100;
const mondayOf = (date: string): string => weekGroupKey(date);

/** The line of a week an entry stands in: the same for all entries of a person, week, target and discipline. */
function rowIdOf(person: string, week: string, target: TimeTarget): string {
	const { task_id, phase_id, project_id } = target;
	const linked = task_id
		? ["task", task_id]
		: phase_id
			? ["phase", phase_id]
			: project_id
				? ["project", project_id]
				: [];
	const worded = [target.manual_project_title, target.manual_phase_title, target.manual_task_title];
	const at = linked.length > 0 ? linked : worded.map((text) => text ?? "");
	return JSON.stringify([person, week, normalizeDiscipline(target.discipline) ?? "", ...at]);
}

const targetOf = (row: PlainRow): Required<TimeTarget> => ({
	discipline: normalizeDiscipline(textOf(row.discipline)),
	manual_phase_title: textOf(row.manual_phase_title),
	manual_project_title: textOf(row.manual_project_title),
	manual_task_title: textOf(row.manual_task_title),
	phase_id: textOf(row.phase_id),
	project_id: textOf(row.project_id),
	task_id: textOf(row.task_id),
});

function entryOf(row: PlainRow, billed = false): TimeEntry {
	const target = targetOf(row);
	const [date, person] = [String(row.date), String(row.person_id)];
	return {
		...target,
		billable: row.billable === true,
		billed,
		date,
		hours: Number(row.hours),
		id: row.id,
		notes: textOf(row.notes),
		start_time: textOf(row.start_time),
		timesheet_row_id: rowIdOf(person, mondayOf(date), target),
		user_id: person,
	};
}

/** What the records an entry points at are called, by the field that names them. */
const labelsOf = (row: PlainRow): Record<string, string | null> => ({
	phase_id: textOf(row.phase_id_title) ?? textOf(row.manual_phase_title),
	project_id: textOf(row.project_id_title) ?? textOf(row.manual_project_title),
	task_id: textOf(row.task_id_title) ?? textOf(row.manual_task_title),
	user_id: textOf(row.person_id_title),
});

type Known = { readonly clients: ReadonlyMap<string, string | null> };

/** The line an entry, a kept line or a task stands for. */
function trackingRow(id: string, row: PlainRow, { clients }: Known): TrackingRow {
	const target = targetOf(row);
	const task = textOf(row.task_id_title) ?? target.manual_task_title;
	const phase = textOf(row.phase_id_title) ?? target.manual_phase_title;
	const project = textOf(row.project_id_title) ?? target.manual_project_title;
	const loose = target.task_id !== null && target.project_id === null;
	return {
		...target,
		discipline: target.discipline ?? undefined,
		id,
		client_name: (target.project_id === null ? null : clients.get(target.project_id)) ?? "",
		phase_title: phase ?? undefined,
		planned_hours: 0,
		project_id: loose ? STANDALONE_TASKS : target.project_id,
		project_title: loose ? (language() === "de" ? "Aufgaben" : "Tasks") : (project ?? task ?? phase ?? "–"),
		task_title: task ?? undefined,
		type: task ? "task" : phase ? "phase" : "project",
	};
}

const equal = (field: string, value: Plain) => ({ field, is: "equal", value }) as const;
const span = (from: string, to: string): NonNullable<Query["filter"]> => [
	{ field: "date", is: "at least", value: from },
	{ field: "date", is: "at most", value: to },
];

/** The person looking. */
const myself = (): TeamMemberOption => ({ id: me()?.id ?? "", full_name: me()?.name ?? "" });

export async function getTimeTrackingContext(): Promise<TimeTrackingContext> {
	const projects_available = isThere("projects");
	return {
		current_user: myself(),
		bills: projects_available && isEditable("invoices"),
		projects_available,
		tasks_available: isThere("tasks"),
		writes: records().writes,
	};
}

const inSpan = (entity: string, person: string, more: NonNullable<Query["filter"]>, signal?: AbortSignal) =>
	allOf(
		{ entity: `time.${entity}`, filter: [equal("person_id", person), ...more], sort: { field: "created_at" } },
		signal,
	);

/** A person's week: its entries, and the lines they stand in, those kept empty, and those of the tasks they have. */
export async function getTimeTrackingWeek(week: string, person: string, signal?: AbortSignal) {
	const end = format(addDays(parseISO(week), 6), "yyyy-MM-dd");
	const [entries, lines, assigned, along, projects, phases, onInvoices] = await Promise.all([
		inSpan("entry", person, span(week, end), signal),
		inSpan("line", person, [equal("week_start", week)], signal),
		allOf({ entity: "tasks.task", filter: [equal("assignee_id", person)] }, signal),
		allOf({ entity: "tasks.task", filter: [{ field: "collaborators", is: "has", value: person }] }, signal),
		allOf({ entity: "projects.project" }, signal),
		allOf({ entity: "projects.phase" }, signal),
		allOf({ entity: "invoices.billed_time", filter: span(week, end) }, signal),
	]);
	const known = { clients: new Map(projects.map((row) => [row.id, textOf(row.client_id_title)])) };
	const rows = new Map<string, TrackingRow>();
	const billed = new Set(onInvoices.map(({ entry_id }) => entry_id));
	for (const row of [...lines, ...entries]) {
		const id = rowIdOf(person, week, targetOf(row));
		if (!rows.has(id)) rows.set(id, trackingRow(id, row, known));
	}
	const shown = new Set([...rows.values()].map(({ task_id }) => task_id));
	const datesOf = (of: readonly PlainRow[]) =>
		new Map(
			of.map((row) => [row.id, { start_date: textOf(row.start_date), end_date: textOf(row.end_date) }] as const),
		);
	const [projectDates, phaseDates] = [datesOf(projects), datesOf(phases)];
	for (const task of new Map([...assigned, ...along].map((row) => [row.id, row])).values()) {
		if (shown.has(task.id) || CLOSED.has(String(task.status))) continue;
		const line = { ...task, discipline: null, task_id: task.id, task_id_title: task.title ?? null };
		const row = trackingRow(`task-${task.id}`, line, known);
		if (shouldShowTrackingRow({ row, weekStart: week, projectDates, phaseDates })) rows.set(row.id, row);
	}
	const placeOf = ({ project_title, phase_title, task_title, discipline }: TrackingRow) =>
		[project_title, phase_title, task_title, discipline].map((text) => text ?? "");
	const inOrder = [...rows.values()].sort((a, b) => {
		const other = placeOf(b);
		return placeOf(a).reduce((order, text, at) => order || text.localeCompare(other[at]!), 0);
	});
	return { rows: inOrder, entries: entries.map((row) => entryOf(row, billed.has(row.id))) };
}

type EntryInput = TimeTarget & {
	date: string;
	hours: number;
	notes?: string | null;
	start_time?: string | null;
	user_id?: string;
};

/** What a page wants set, by the names the records have; nobody named: the person looking. */
function stored(entity: "entry" | "line", { user_id, ...patch }: Partial<EntryInput> & { week_start?: string }) {
	const set = settable(timeApp.entities[entity]!, patch);
	if (typeof set.hours === "number") set.hours = Math.round(set.hours * 100) / 100;
	return user_id ? { ...set, person_id: user_id } : set;
}

const saved = async (wanted: Wanted): Promise<PlainRow> => {
	const { ids } = await writable("time").change([wanted]);
	return rowOf(`time.${wanted.entity}`, ids[0]!);
};

/** Keeps an empty line in the week that starts at `date`. */
export async function addTrackingRow({ date, ...input }: TimeTarget & { date: string; user_id?: string }) {
	const row = await saved({ entity: "line", set: stored("line", { ...input, week_start: date }) });
	const target = targetOf(row);
	return { ...target, id: rowIdOf(String(row.person_id), date, target) } satisfies TimesheetRow;
}

export const createTimeEntry = async (input: EntryInput): Promise<TimeEntry> =>
	entryOf(await saved({ entity: "entry", set: stored("entry", input) }));

export const updateTimeEntry = async (id: string, patch: Partial<EntryInput>): Promise<TimeEntry> =>
	entryOf(await saved({ entity: "entry", id, set: stored("entry", patch) }));

export async function deleteTimeEntry(id: string): Promise<void> {
	await writable("time").change([{ entity: "entry", id, remove: true }]);
}

/** Adds somebody who logs time on a task to its collaborators: it then shows in their next weeks too. */
export async function joinTask(id: string, person: string): Promise<void> {
	if (!isEditable("tasks")) return;
	const task = await rowOf("tasks.task", id);
	const along = String(task.collaborators ?? "")
		.split(",")
		.filter(Boolean);
	if (task.assignee_id === person || along.includes(person)) return;
	await writable("tasks").change([{ entity: "task", id, set: { collaborators: [...along, person].join(",") } }]);
}

/** Takes a line out of its week, with the time logged in it. */
export async function deleteTimesheetRow(id: string): Promise<void> {
	const [person, week] = JSON.parse(id) as [string, string];
	const end = format(addDays(parseISO(week), 6), "yyyy-MM-dd");
	const [entries, lines] = await Promise.all([
		inSpan("entry", person, span(week, end)),
		inSpan("line", person, [equal("week_start", week)]),
	]);
	const own = (entity: string, rows: readonly PlainRow[]): Wanted[] =>
		rows
			.filter((row) => rowIdOf(person, week, targetOf(row)) === id)
			.map((row) => ({ entity, id: row.id, remove: true }));
	await writable("time").change([...own("entry", entries), ...own("line", lines)]);
}

export async function getProjectsCatalog(signal?: AbortSignal): Promise<ProjectOption[]> {
	const rows = await allOf({ entity: "projects.project" }, signal);
	return rows.map((row) => ({
		client_id: textOf(row.client_id),
		client_name: textOf(row.client_id_title),
		id: row.id,
		title: String(row.title),
	}));
}

const options = (rows: readonly PlainRow[]): Option[] => rows.map(({ id, title }) => ({ id, title: String(title) }));
const tasksWhere = async (filter: NonNullable<Query["filter"]>, signal?: AbortSignal) => {
	const rows = await allOf({ entity: "tasks.task", filter, sort: { field: "title" } }, signal);
	return options(rows.filter(({ status }) => !CLOSED.has(String(status))));
};

export const getPhasesCatalog = async (project: string, signal?: AbortSignal): Promise<Option[]> =>
	options(await allOf({ entity: "projects.phase", filter: [equal("project_id", project)] }, signal));

export const getTasksCatalog = (phase: string, signal?: AbortSignal): Promise<Option[]> =>
	tasksWhere([equal("phase_id", phase)], signal);

/** The tasks of a project that are in none of its phases. */
export const getProjectGeneralTasksCatalog = (project: string, signal?: AbortSignal): Promise<Option[]> =>
	tasksWhere([equal("project_id", project), { field: "phase_id", is: "empty" }], signal);

export const getAllTasksCatalog = (signal?: AbortSignal): Promise<Option[]> => tasksWhere([], signal);

/** The company's people, the person looking first when no contact stands for them yet. */
export async function getTeamMembersCatalog(signal?: AbortSignal): Promise<TeamMemberOption[]> {
	const team = await allOf(
		{ entity: "contacts.contact", filter: [{ field: "roles", is: "has", value: "team" }] },
		signal,
	);
	const others = people().filter(({ id }) => id !== myself().id);
	return [
		myself(),
		...others.map(({ id, name }) => ({ id, full_name: name })),
		...team.map(({ id, display_name }) => ({ id, full_name: String(display_name) })),
	];
}

// ── reports ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export type ReportGroupBy =
	| "user"
	| "project"
	| "phase"
	| "task"
	| "day"
	| "week"
	| "month"
	| "quarter"
	| "client"
	| "discipline";

export interface TimeEntrySummarizeGroup {
	entry_count: number;
	hours: number;
	key: Record<string, string | null>;
	labels: Record<string, string | null>;
}

export interface TimeEntrySummarizeResult {
	groups: TimeEntrySummarizeGroup[];
	total_hours: number;
}

export interface SummarizeTimeEntriesParams {
	client_name_contains?: string;
	client_names?: string[];
	date_from: string;
	date_to: string;
	disciplines?: string[];
	group_by: ReportGroupBy[];
	notes_contains?: string;
	phase_ids?: string[];
	project_ids?: string[];
	project_name_contains?: string;
	task_ids?: string[];
	user_ids?: string[];
}

export interface ListTimeEntriesParams {
	client_name_contains?: string;
	client_names?: string[];
	date_from: string;
	date_to: string;
	disciplines?: string[];
	notes_contains?: string;
	page?: number;
	page_size?: number;
	phase_ids?: string[];
	project_ids?: string[];
	project_name_contains?: string;
	task_ids?: string[];
	user_ids?: string[];
}

export interface TimeEntryListResult {
	entries: (TimeEntry & { labels: Record<string, string | null> })[];
	page: number;
	page_size: number;
	total_count: number;
	total_hours: number;
}

export interface GroupNotes {
	key_id: string;
	notes: string;
}

/** The projects the entries name: whose they are, and what they are called. */
interface ProjectsKnown {
	readonly clients: ReadonlyMap<string, string | null>;
	readonly titles: ReadonlyMap<string, string>;
}

async function matching(input: Omit<ListTimeEntriesParams, "page" | "page_size">, signal?: AbortSignal) {
	const [rows, projects] = await Promise.all([
		allOf({ entity: "time.entry", filter: span(input.date_from, input.date_to), sort: { field: "date" } }, signal),
		getProjectsCatalog(signal),
	]);
	const known: ProjectsKnown = {
		clients: new Map(projects.map(({ id, client_name }) => [id, client_name])),
		titles: new Map(projects.map(({ id, title }) => [id, title])),
	};
	const among = (wanted: readonly string[] | undefined, value: string | null | undefined) =>
		!wanted?.length || (value != null && wanted.includes(value));
	const says = (needle: string | undefined, text: string | null | undefined) =>
		!needle?.trim() || (text ?? "").toLowerCase().includes(needle.trim().toLowerCase());
	const entries = rows
		.map((row) => ({ ...entryOf(row), labels: labelsOf(row) }))
		.filter((entry) => {
			const client = entry.project_id ? known.clients.get(entry.project_id) : null;
			const project = entry.project_id ? known.titles.get(entry.project_id) : entry.manual_project_title;
			return (
				among(input.user_ids, entry.user_id) &&
				among(input.project_ids, entry.project_id) &&
				among(input.phase_ids, entry.phase_id) &&
				among(input.task_ids, entry.task_id) &&
				among(input.disciplines, entry.discipline) &&
				among(input.client_names, client) &&
				says(input.notes_contains, entry.notes) &&
				says(input.project_name_contains, project) &&
				says(input.client_name_contains, client)
			);
		});
	return { entries, known };
}

function groupKey(
	entry: TimeEntry,
	dimensions: readonly ReportGroupBy[],
	{ clients }: ProjectsKnown,
): Record<string, string | null> {
	const pick: Record<ReportGroupBy, () => [string, string | null]> = {
		user: () => ["user_id", entry.user_id],
		project: () => ["project_id", entry.project_id ?? null],
		phase: () => ["phase_id", entry.phase_id ?? null],
		task: () => ["task_id", entry.task_id ?? null],
		day: () => ["date", entry.date],
		week: () => ["week_start", weekGroupKey(entry.date)],
		month: () => ["month_start", monthGroupKey(entry.date)],
		quarter: () => ["quarter_start", quarterGroupKey(entry.date)],
		client: () => ["client_name", (entry.project_id ? clients.get(entry.project_id) : null) ?? null],
		discipline: () => ["discipline", entry.discipline ?? null],
	};
	return Object.fromEntries(dimensions.map((dimension) => pick[dimension]()));
}

export async function summarizeTimeEntries(
	input: SummarizeTimeEntriesParams,
	signal?: AbortSignal,
): Promise<TimeEntrySummarizeResult & { notes: GroupNotes[] }> {
	const { entries, known } = await matching(input, signal);
	const buckets = new Map<string, { key: Record<string, string | null>; entries: typeof entries }>();
	for (const entry of entries) {
		const key = groupKey(entry, input.group_by, known);
		const id = serializeReportGroupKey(key);
		const bucket = buckets.get(id) ?? { key, entries: [] };
		bucket.entries.push(entry);
		buckets.set(id, bucket);
	}
	const groups = [...buckets.values()].map(({ key, entries: own }) => ({
		key,
		labels: Object.fromEntries(
			Object.entries(key).map(([field, value]) => [field, value === null ? null : (own[0]?.labels[field] ?? value)]),
		),
		hours: hoursOf(own),
		entry_count: own.length,
	}));
	return {
		groups: groups.sort((a, b) => b.hours - a.hours),
		total_hours: hoursOf(entries),
		notes: [...buckets].flatMap(([key_id, { entries: own }]) => {
			const notes = [...new Set(own.flatMap((entry) => (entry.notes ? [entry.notes] : [])))].join("\n");
			return notes ? [{ key_id, notes }] : [];
		}),
	};
}

export async function listTimeEntries(
	input: ListTimeEntriesParams,
	signal?: AbortSignal,
): Promise<TimeEntryListResult> {
	const { entries } = await matching(input, signal);
	const { page = 1, page_size = 500 } = input;
	return {
		entries: entries.slice((page - 1) * page_size, page * page_size),
		total_count: entries.length,
		total_hours: hoursOf(entries),
		page,
		page_size,
	};
}

function reportOf(row: PlainRow): SavedTimeReport {
	let filters: SavedTimeReportFilters = {};
	try {
		filters = JSON.parse(String(row.filters ?? "{}")) as SavedTimeReportFilters;
	} catch {
		// An agent wrote something else: the report opens with the usual span.
	}
	return {
		created_at: String(row.created_at),
		filters,
		group_by: String(row.group_by ?? "project").split(",") as ReportGroupBy[],
		id: row.id,
		notes: textOf(row.notes),
		title: String(row.title),
		updated_at: String(row.updated_at),
	};
}

const reportSet = ({ filters, group_by, ...rest }: Partial<SavedTimeReportInput>) => ({
	...settable(timeApp.entities.report!, rest),
	...(filters === undefined ? {} : { filters: JSON.stringify(filters) }),
	...(group_by === undefined ? {} : { group_by: group_by.join(",") }),
});

export async function listSavedReports(
	params: SavedTimeReportListParams = {},
	signal?: AbortSignal,
): Promise<SavedTimeReportListResult> {
	const { page = 1, pageSize = 50, search, sortBy = "updated_at", sortOrder = "desc", group_by } = params;
	const found = await records().find(
		{
			entity: "report",
			...(search ? { search } : {}),
			...(group_by ? { filter: [{ field: "group_by", is: "has", value: group_by }] } : {}),
			sort: { field: sortBy, ...(sortOrder === "desc" ? { down: true } : {}) },
			limit: pageSize,
			offset: (page - 1) * pageSize,
		},
		signal,
	);
	return { data: (found.rows as PlainRow[]).map(reportOf), page, pageSize, total: found.total };
}

export const getSavedReport = async (id: string, signal?: AbortSignal): Promise<SavedTimeReport> =>
	reportOf(await rowOf("time.report", id, signal));

export const createSavedReport = async (input: SavedTimeReportInput): Promise<SavedTimeReport> =>
	reportOf(await saved({ entity: "report", set: reportSet(input) }));

export const updateSavedReport = async (id: string, input: Partial<SavedTimeReportInput>): Promise<SavedTimeReport> =>
	reportOf(await saved({ entity: "report", id, set: reportSet(input) }));

export async function deleteSavedReports(ids: readonly string[]): Promise<void> {
	await writable("time").change(ids.map((id) => ({ entity: "report", id, remove: true })));
}

export interface SavedTimeReportFilters {
	client_name_contains?: string;
	client_names?: string[];
	date_from?: string;
	date_preset?: string;
	date_to?: string;
	disciplines?: string[];
	notes_contains?: string;
	phase_ids?: string[];
	project_ids?: string[];
	project_name_contains?: string;
	recipient_client_id?: string | null;
	recipient_custom_info?: string;
	report_type?: "aggregations" | "entries";
	show_client_as_recipient?: boolean;
	show_company_letterhead?: boolean;
	show_contact_email?: boolean;
	show_contact_name?: boolean;
	show_description?: boolean;
	show_description_summary?: boolean;
	/** Parent dimension that opens Heading → Table → Summary; null = none. */
	table_break?: ReportGroupBy | null;
	task_ids?: string[];
	user_ids?: string[];
}

export interface SavedTimeReport {
	created_at: string;
	filters: SavedTimeReportFilters;
	group_by: ReportGroupBy[];
	id: string;
	notes: string | null;
	title: string;
	updated_at: string;
}

export interface SavedTimeReportInput {
	filters: SavedTimeReportFilters;
	group_by: ReportGroupBy[];
	notes?: string | null;
	title: string;
}

export type SavedTimeReportSortColumn = "title" | "updated_at" | "created_at";

export interface SavedTimeReportListParams {
	group_by?: ReportGroupBy;
	page?: number;
	pageSize?: number;
	search?: string;
	sortBy?: SavedTimeReportSortColumn;
	sortOrder?: "asc" | "desc";
}

export interface SavedTimeReportListResult {
	data: SavedTimeReport[];
	page: number;
	pageSize: number;
	total: number;
}

export interface SavedTimeReportSnapshotPayload {
	entries?: Array<{
		date: string;
		discipline: string | null;
		hours: number;
		labels?: Record<string, string | null>;
		notes: string | null;
		phase_id: string | null;
		project_id: string | null;
		task_id: string | null;
		user_id: string;
	}>;
	filters: SavedTimeReport["filters"];
	group_by: ReportGroupBy[];
	group_summaries?: Record<string, string>;
	groups?: TimeEntrySummarizeGroup[];
	report_type: "aggregations" | "entries";
	show_description?: boolean;
	show_description_summary?: boolean;
	table_break?: ReportGroupBy | null;
	total_count?: number;
	total_hours: number;
}

export interface SavedTimeReportSnapshotListItem {
	as_of_date: string;
	created_at: string;
	created_by: string;
	id: string;
	report_id: string;
	total_hours: number;
	updated_at: string;
	version_label: string;
}

export interface SavedTimeReportSnapshot extends SavedTimeReportSnapshotListItem {
	payload: SavedTimeReportSnapshotPayload;
}

export interface SavedTimeReportSnapshotInput {
	as_of_date: string;
	payload: SavedTimeReportSnapshotPayload;
	version_label: string;
}

function snapshotOf(row: PlainRow): SavedTimeReportSnapshotListItem {
	return {
		as_of_date: String(row.as_of_date),
		created_at: String(row.created_at),
		created_by: String(row.author ?? ""),
		id: row.id,
		report_id: String(row.report_id),
		total_hours: Number(row.total_hours ?? 0),
		updated_at: String(row.updated_at),
		version_label: String(row.version_label),
	};
}

export async function listSavedReportSnapshots(
	reportId: string,
	signal?: AbortSignal,
): Promise<{ data: SavedTimeReportSnapshotListItem[]; total: number }> {
	const rows = await allOf({ entity: "time.snapshot", filter: [equal("report_id", reportId)] }, signal);
	return { data: rows.map(snapshotOf), total: rows.length };
}

export async function getSavedReportSnapshot(id: string, signal?: AbortSignal): Promise<SavedTimeReportSnapshot> {
	const row = await rowOf("time.snapshot", id, signal);
	return { ...snapshotOf(row), payload: JSON.parse(String(row.payload)) as SavedTimeReportSnapshotPayload };
}

export async function createSavedReportSnapshot(reportId: string, input: SavedTimeReportSnapshotInput): Promise<void> {
	const { payload, ...rest } = input;
	const total_hours = Math.round(payload.total_hours * 100) / 100;
	await saved({
		entity: "snapshot",
		set: { ...rest, report_id: reportId, total_hours, payload: JSON.stringify(payload) },
	});
}

export async function updateSavedReportSnapshot(id: string, input: { as_of_date?: string; version_label?: string }) {
	await saved({ entity: "snapshot", id, set: settable(timeApp.entities.snapshot!, input) });
}

export async function deleteSavedReportSnapshot(id: string): Promise<void> {
	await writable("time").change([{ entity: "snapshot", id, remove: true }]);
}

/** The contact a report is for: by its id, or by exactly this name. */
export async function getReportContact(
	{ id, name }: { id?: string | undefined; name?: string | undefined },
	signal?: AbortSignal,
): Promise<ReportRecipientContact | null> {
	const [row] = await allOf(
		{ entity: "contacts.contact", filter: [id ? equal("id", id) : equal("display_name", name ?? "")] },
		signal,
	);
	if (row === undefined) return null;
	return {
		id: row.id,
		address_city: textOf(row.address_city),
		address_country: textOf(row.address_country),
		address_info: textOf(row.address_info),
		address_street: textOf(row.address_street),
		address_zip: textOf(row.address_zip),
		contact_name: textOf(row.contact_name),
		display_name: textOf(row.display_name),
		email: textOf(row.email),
		vat_id: textOf(row.vat_id),
	};
}

/** Bills a client's open time in a span: the draft invoice. */
export async function billTime(input: {
	client?: string;
	from: string;
	project?: string;
	to: string;
}): Promise<string> {
	return (await writable("invoices").act("from_time", undefined, input)).id;
}
