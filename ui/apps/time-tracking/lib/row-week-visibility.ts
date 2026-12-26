import { endOfWeek, format, parseISO } from "date-fns";
import type { TrackingRow } from "../api.ts";

export interface EntityDateRange {
	end_date: string | null;
	start_date: string | null;
}

/** Whether the week overlaps the dates, both ends included; an open end reaches on. */
function weekOverlapsRange(weekStart: string, { start_date, end_date }: EntityDateRange): boolean {
	const weekEnd = format(endOfWeek(parseISO(weekStart), { weekStartsOn: 1 }), "yyyy-MM-dd");
	return !(end_date && weekStart > end_date) && !(start_date && weekEnd < start_date);
}

/** Whether an assigned task without time shows in a week: while its phase runs, or else its project. */
export function shouldShowTrackingRow(input: {
	phaseDates: ReadonlyMap<string, EntityDateRange>;
	projectDates: ReadonlyMap<string, EntityDateRange>;
	row: TrackingRow;
	weekStart: string;
}): boolean {
	const { row, weekStart, projectDates, phaseDates } = input;
	const phase = row.phase_id ? phaseDates.get(row.phase_id) : undefined;
	const project = row.project_id ? projectDates.get(row.project_id) : undefined;
	const range = [phase, project].find((one) => one?.start_date || one?.end_date);
	return range === undefined || weekOverlapsRange(weekStart, range);
}
