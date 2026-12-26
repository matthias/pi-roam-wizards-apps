import type { TimesheetRow, TrackingRow } from "../api.ts";
import type { TimeTrackingWeek } from "./time-tracking-week-cache.ts";

export function addOptimisticRow(week: TimeTrackingWeek | undefined, row: TrackingRow): TimeTrackingWeek | undefined {
	if (!week || week.rows.some((current) => current.id === row.id)) {
		return week;
	}
	return { ...week, rows: [...week.rows, row] };
}

export function reconcileAddedRow(
	week: TimeTrackingWeek | undefined,
	temporaryId: string,
	saved: TimesheetRow,
): TimeTrackingWeek | undefined {
	if (!week) {
		return week;
	}
	const there = week.rows.some((row) => row.id === saved.id);
	return {
		...week,
		rows: there
			? week.rows.filter((row) => row.id !== temporaryId)
			: week.rows.map((row) => (row.id === temporaryId ? { ...row, id: saved.id } : row)),
	};
}

export function removeRow(week: TimeTrackingWeek | undefined, rowId: string): TimeTrackingWeek | undefined {
	if (!week) {
		return week;
	}
	return {
		...week,
		entries: week.entries.filter((entry) => entry.timesheet_row_id !== rowId),
		rows: week.rows.filter((row) => row.id !== rowId),
	};
}
