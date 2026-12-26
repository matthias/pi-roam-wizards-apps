import { useEffect, useState } from "react";
import type { SavedTimeReport } from "../api.ts";
import {
	createDefaultReportState,
	type ReportBuilderState,
	reportStateFromSavedFilters,
	reportStateFromSearchParams,
	reportStateToSearchParams,
} from "../lib/report-url-state.ts";

type SetSearchParams = (next: URLSearchParams, options?: { replace?: boolean }) => void;

export function useReportDetailState(input: {
	isNew: boolean;
	savedReport: SavedTimeReport | undefined;
	searchParams: URLSearchParams;
	setSearchParams: SetSearchParams;
}) {
	const { isNew, savedReport, searchParams, setSearchParams } = input;

	const [state, setState] = useState<ReportBuilderState>(() =>
		isNew ? reportStateFromSearchParams(searchParams) : createDefaultReportState(),
	);
	const [hydratedSavedId, setHydratedSavedId] = useState<string | null>(null);

	useEffect(() => {
		if (!savedReport || hydratedSavedId === savedReport.id) {
			return;
		}
		setState(
			reportStateFromSavedFilters(
				savedReport.filters,
				savedReport.group_by,
				savedReport.title,
				savedReport.notes ?? "",
			),
		);
		setHydratedSavedId(savedReport.id);
	}, [savedReport, hydratedSavedId]);

	useEffect(() => {
		if (!isNew) {
			return;
		}
		const params = reportStateToSearchParams(state);
		const next = params.toString();
		if (next !== searchParams.toString()) {
			setSearchParams(params, { replace: true });
		}
	}, [isNew, state, searchParams, setSearchParams]);

	return { state, setState, hydratedSavedId, setHydratedSavedId };
}
