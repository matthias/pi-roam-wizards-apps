import type { TimeEntry, TrackingRow } from "../api.ts";

export interface TimeTrackingWeek {
	entries: TimeEntry[];
	rows: TrackingRow[];
}

export interface EntryIdentity {
	discipline?: string | null;
	manual_phase_title?: string | null;
	manual_project_title?: string | null;
	manual_task_title?: string | null;
	phase_id?: string | null;
	project_id?: string | null;
	task_id?: string | null;
}

export interface OptimisticEntryInput extends EntryIdentity {
	date: string;
	entryId?: string;
	hours: number;
	notes?: string | null;
	row: TrackingRow;
	start_time?: string | null;
	temporaryId: string;
	userId: string;
}

export interface MoveEntryInput extends EntryIdentity {
	date: string;
	entryId: string;
	hours?: number;
	notes?: string | null;
	start_time?: string | null;
	user_id?: string;
}

function dedupeEntries(entries: TimeEntry[]): TimeEntry[] {
	const seen = new Set<string>();
	return entries.filter((entry) => {
		if (seen.has(entry.id)) {
			return false;
		}
		seen.add(entry.id);
		return true;
	});
}

export function upsertOptimisticEntry(
	week: TimeTrackingWeek | undefined,
	input: OptimisticEntryInput,
): TimeTrackingWeek | undefined {
	if (!week) {
		return week;
	}
	const existingIndex = week.entries.findIndex((entry) => entry.id === input.entryId);
	const existing = week.entries[existingIndex];
	const optimistic: TimeEntry = {
		billable: existing?.billable ?? true,
		billed: existing?.billed ?? false,
		date: input.date,
		discipline: input.discipline ?? input.row.discipline ?? null,
		hours: input.hours,
		id: existing?.id ?? input.temporaryId,
		manual_phase_title: input.manual_phase_title ?? null,
		manual_project_title: input.manual_project_title ?? null,
		manual_task_title: input.manual_task_title ?? null,
		notes: input.notes ?? null,
		phase_id: input.phase_id ?? null,
		project_id: input.project_id ?? null,
		start_time: input.start_time ?? existing?.start_time ?? null,
		task_id: input.task_id ?? null,
		timesheet_row_id: input.row.id,
		user_id: input.userId,
	};
	const entries = [...week.entries];
	if (existingIndex >= 0) {
		entries[existingIndex] = { ...existing, ...optimistic };
	} else {
		entries.push(optimistic);
	}
	const rows = week.rows.some((row) => row.id === input.row.id) ? week.rows : [...week.rows, input.row];
	return { ...week, entries, rows };
}

export function reconcileSavedEntry(
	week: TimeTrackingWeek | undefined,
	saved: TimeEntry,
	input: OptimisticEntryInput,
): TimeTrackingWeek | undefined {
	if (!week) {
		return week;
	}
	const sourceRow = input.row;
	const targetRowId = saved.timesheet_row_id;
	const replacesSyntheticRow = sourceRow.id.startsWith("task-") || sourceRow.id.startsWith("opt_");
	let rows = replacesSyntheticRow
		? week.rows.map((row) => (row.id === sourceRow.id ? { ...row, id: targetRowId } : row))
		: week.rows;
	if (!rows.some((row) => row.id === targetRowId)) {
		rows = [...rows, { ...sourceRow, id: targetRowId }];
	}
	rows = rows.filter((row, index) => rows.findIndex((candidate) => candidate.id === row.id) === index);
	const entries = week.entries.filter(
		(entry) => entry.id !== input.temporaryId && entry.id !== input.entryId && entry.id !== saved.id,
	);
	entries.push(saved);
	return { ...week, entries: dedupeEntries(entries), rows };
}

export function removeEntry(week: TimeTrackingWeek | undefined, entryId: string): TimeTrackingWeek | undefined {
	return week
		? {
				...week,
				entries: week.entries.filter((entry) => entry.id !== entryId),
			}
		: week;
}

export function moveEntryOptimistically(
	week: TimeTrackingWeek | undefined,
	input: MoveEntryInput,
): TimeTrackingWeek | undefined {
	if (!week) {
		return week;
	}
	const { entryId: _entryId, manual_phase_title, manual_project_title, manual_task_title, ...patch } = input;
	return {
		...week,
		entries: week.entries.map((entry) =>
			entry.id === input.entryId
				? {
						...entry,
						...patch,
						discipline: input.discipline === undefined ? entry.discipline : input.discipline,
						manual_phase_title: manual_phase_title === undefined ? entry.manual_phase_title : manual_phase_title,
						manual_project_title:
							manual_project_title === undefined ? entry.manual_project_title : manual_project_title,
						manual_task_title: manual_task_title === undefined ? entry.manual_task_title : manual_task_title,
						user_id: input.user_id ?? entry.user_id,
					}
				: entry,
		),
	};
}

export function reconcileMovedEntry(
	week: TimeTrackingWeek | undefined,
	originalId: string,
	saved: TimeEntry,
): TimeTrackingWeek | undefined {
	if (!week) {
		return week;
	}
	const entries = week.entries.filter((entry) => entry.id !== originalId && entry.id !== saved.id);
	entries.push(saved);
	return { ...week, entries: dedupeEntries(entries) };
}

export function updateEntryOptimistically(
	week: TimeTrackingWeek | undefined,
	entryId: string,
	patch: Partial<TimeEntry>,
): TimeTrackingWeek | undefined {
	return week
		? {
				...week,
				entries: week.entries.map((entry) => (entry.id === entryId ? { ...entry, ...patch } : entry)),
			}
		: week;
}
