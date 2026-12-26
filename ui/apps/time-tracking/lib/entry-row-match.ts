import type { TrackingRow } from "../api.ts";
import { normalizeDiscipline } from "./discipline.ts";

/** Fields used to attach an entry to a timesheet/assignment row. */
export interface TimeEntryRowIdentity {
	discipline?: string | null;
	manual_phase_title?: string | null;
	manual_project_title?: string | null;
	manual_task_title?: string | null;
	phase_id?: string | null;
	project_id?: string | null;
	task_id?: string | null;
	timesheet_row_id?: string | null;
}

/** Lines with time or kept empty have their own id; an assigned task without time is `task-<id>`. */
export function isPersistedTimesheetRowId(id: string | null | undefined): id is string {
	return typeof id === "string" && id.length > 0 && !id.startsWith("task-");
}

function sameTitle(left: string | null | undefined, right: string | null | undefined): boolean {
	const a = left?.trim() || "";
	const b = right?.trim() || "";
	return Boolean(a) && a === b;
}

function sameIdentity(entry: TimeEntryRowIdentity, row: TrackingRow): boolean {
	if (row.task_id || row.type === "task") {
		if (row.task_id) {
			return entry.task_id === row.task_id;
		}
		return !entry.task_id && sameTitle(entry.manual_task_title, row.task_title ?? row.project_title);
	}
	if (row.phase_id || row.type === "phase") {
		if (row.phase_id) {
			return entry.phase_id === row.phase_id && !entry.task_id;
		}
		return (
			!(entry.phase_id || entry.task_id) && sameTitle(entry.manual_phase_title, row.phase_title ?? row.project_title)
		);
	}
	if (row.project_id) {
		return entry.project_id === row.project_id && !entry.phase_id && !entry.task_id;
	}
	return (
		!(entry.project_id || entry.phase_id || entry.task_id) && sameTitle(entry.manual_project_title, row.project_title)
	);
}

/** Whether an entry stands in a line: by the line's id, or by what it is spent on where the line has no time yet. */
export function entryMatchesRow(entry: TimeEntryRowIdentity, row: TrackingRow): boolean {
	if (entry.timesheet_row_id && entry.timesheet_row_id === row.id) {
		return true;
	}
	if (isPersistedTimesheetRowId(entry.timesheet_row_id) && entry.timesheet_row_id !== row.id) {
		return false;
	}
	return sameIdentity(entry, row) && normalizeDiscipline(entry.discipline) === normalizeDiscipline(row.discipline);
}
