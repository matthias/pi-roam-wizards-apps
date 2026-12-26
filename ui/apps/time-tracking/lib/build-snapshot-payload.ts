import type { SavedTimeReportSnapshotPayload, TimeEntryListResult, TimeEntrySummarizeGroup } from "../api.ts";
import type { ReportBuilderState } from "./report-url-state.ts";
import { reportStateToSavedFilters } from "./report-url-state.ts";

export function buildSnapshotPayload(input: {
	entries?: TimeEntryListResult["entries"];
	groupSummaries: Map<string, string>;
	groups?: TimeEntrySummarizeGroup[];
	state: ReportBuilderState;
	totalCount?: number;
	totalHours: number;
}): SavedTimeReportSnapshotPayload {
	const { state } = input;
	if (state.report_type === "entries") {
		return {
			report_type: "entries",
			group_by: state.group_by,
			table_break: state.table_break,
			show_description: state.show_description,
			filters: reportStateToSavedFilters(state),
			entries: (input.entries ?? []).map((entry) => ({
				date: entry.date,
				hours: entry.hours,
				labels: entry.labels,
				notes: entry.notes,
				user_id: entry.user_id,
				project_id: entry.project_id ?? null,
				phase_id: entry.phase_id ?? null,
				task_id: entry.task_id ?? null,
				discipline: entry.discipline ?? null,
			})),
			total_hours: input.totalHours,
			total_count: input.totalCount ?? 0,
		};
	}

	return {
		report_type: "aggregations",
		group_by: state.group_by,
		table_break: state.table_break,
		show_description_summary: state.show_description_summary,
		filters: reportStateToSavedFilters(state),
		groups: input.groups ?? [],
		group_summaries: Object.fromEntries(input.groupSummaries),
		total_hours: input.totalHours,
	};
}
