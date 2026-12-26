import { isSameDay, parseISO } from "date-fns";
import type { TimeEntry, TrackingRow } from "../api.ts";
import { normalizeDiscipline } from "../lib/discipline.ts";
import { entryMatchesRow, isPersistedTimesheetRowId } from "../lib/entry-row-match.ts";

export function getTotalHoursForRow(row: TrackingRow, timeEntries: TimeEntry[]) {
	return timeEntries
		.filter((entry) => entryMatchesRow(entry, row))
		.reduce((sum, entry) => sum + Number(entry.hours), 0);
}

export function getTotalHoursForDay(date: Date, timeEntries: TimeEntry[]) {
	return timeEntries
		.filter((entry) => isSameDay(parseISO(entry.date), date))
		.reduce((sum, entry) => sum + Number(entry.hours), 0);
}

export function getGrandTotal(timeEntries: TimeEntry[]) {
	return timeEntries.reduce((sum, entry) => sum + Number(entry.hours), 0);
}

export function isGeneralTrackingRow(row: TrackingRow): boolean {
	return normalizeDiscipline(row.discipline) == null;
}

/** Prefer a persisted Allgemein row when assignment + DB rows both exist. */
export function pickGeneralTrackingRow(rows: TrackingRow[]): TrackingRow | undefined {
	const general = rows.filter(isGeneralTrackingRow);
	if (general.length === 0) {
		return;
	}
	return general.find((row) => isPersistedTimesheetRowId(row.id)) ?? general[0];
}

/**
 * Target row for hours logged on a task header (no ↳ Allgemein sub-row).
 * Synthesizes an unspecified-discipline identity when only named rows exist.
 */
export function generalRowForTaskGroup(rows: TrackingRow[]): TrackingRow | undefined {
	const existing = pickGeneralTrackingRow(rows);
	if (existing) {
		return existing;
	}
	const source = rows[0];
	if (!source) {
		return;
	}
	return {
		...source,
		discipline: undefined,
		id: source.task_id ? `task-${source.task_id}` : source.id,
	};
}

export function namedDisciplineRows(rows: TrackingRow[]): TrackingRow[] {
	return rows.filter((row) => !isGeneralTrackingRow(row));
}
