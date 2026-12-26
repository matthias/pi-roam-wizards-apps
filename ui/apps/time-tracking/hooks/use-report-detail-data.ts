import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "../../../platform/query.ts";
import { listTimeEntries, summarizeTimeEntries } from "../api.ts";
import type { ReportBuilderState } from "../lib/report-url-state.ts";

export function useReportDetailData(state: ReportBuilderState) {
	const [entriesPage, setEntriesPage] = useState(1);

	const filterKey = useMemo(
		() => ({
			date_from: state.date_from,
			date_to: state.date_to,
			client_names: state.client_names,
			project_ids: state.project_ids,
			phase_ids: state.phase_ids,
			task_ids: state.task_ids,
			user_ids: state.user_ids,
			disciplines: state.disciplines,
			notes_contains: state.notes_contains,
			project_name_contains: state.project_name_contains,
			client_name_contains: state.client_name_contains,
		}),
		[
			state.date_from,
			state.date_to,
			state.client_names,
			state.project_ids,
			state.phase_ids,
			state.task_ids,
			state.user_ids,
			state.disciplines,
			state.notes_contains,
			state.project_name_contains,
			state.client_name_contains,
		],
	);

	useEffect(() => {
		setEntriesPage(1);
	}, [filterKey, state.report_type]);

	const toListFilters = useCallback(
		() => ({
			date_from: state.date_from,
			date_to: state.date_to,
			client_names: state.client_names.length ? state.client_names : undefined,
			project_ids: state.project_ids.length ? state.project_ids : undefined,
			phase_ids: state.phase_ids.length ? state.phase_ids : undefined,
			task_ids: state.task_ids.length ? state.task_ids : undefined,
			user_ids: state.user_ids.length ? state.user_ids : undefined,
			disciplines: state.disciplines.length ? state.disciplines : undefined,
			notes_contains: state.notes_contains.trim() || undefined,
			project_name_contains: state.project_name_contains.trim() || undefined,
			client_name_contains: state.client_name_contains.trim() || undefined,
		}),
		[state],
	);

	const summarizeQuery = useQuery({
		queryKey: ["time-tracking", "summarize", filterKey, state.group_by],
		queryFn: ({ signal }) =>
			summarizeTimeEntries(
				{
					...toListFilters(),
					group_by: state.group_by,
				},
				signal,
			),
		enabled: state.report_type === "aggregations",
	});

	const entriesQuery = useQuery({
		queryKey: ["time-tracking", "report-entries", filterKey, entriesPage],
		queryFn: ({ signal }) =>
			listTimeEntries(
				{
					...toListFilters(),
					page: entriesPage,
					page_size: 200,
				},
				signal,
			),
		enabled: state.report_type === "entries",
	});

	/** What was noted in the entries of each group. */
	const groupSummaries = useMemo(
		() => new Map((summarizeQuery.data?.notes ?? []).map(({ key_id, notes }) => [key_id, notes])),
		[summarizeQuery.data],
	);

	return {
		entriesPage,
		setEntriesPage,
		entriesQuery,
		groupSummaries,
		summarizeQuery,
	};
}
