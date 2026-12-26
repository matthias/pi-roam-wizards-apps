import type { Dispatch, SetStateAction } from "react";
import { toast } from "sonner";
import { useTranslation } from "../../../platform/i18n.ts";
import { useMutation, useQueryClient } from "../../../platform/query.ts";
import { useNavigate } from "../../../platform/router.tsx";
import {
	createSavedReport,
	createSavedReportSnapshot,
	type TimeEntryListResult,
	type TimeEntrySummarizeGroup,
	updateSavedReport,
} from "../api.ts";
import { buildSnapshotPayload } from "../lib/build-snapshot-payload.ts";
import type { ReportBuilderState } from "../lib/report-url-state.ts";
import { reportStateToSavedFilters } from "../lib/report-url-state.ts";
import { timeTrackingPaths } from "../lib/time-tracking-routes.ts";
import { timeTrackingKeys } from "./use-time-tracking.ts";

export function useReportDetailMutations(input: {
	entries?: TimeEntryListResult["entries"];
	entriesTotalCount?: number;
	entriesTotalHours?: number;
	groupSummaries: Map<string, string>;
	groups?: TimeEntrySummarizeGroup[];
	groupsTotalHours?: number;
	isNew: boolean;
	onSnapshotStored: () => void;
	reportId: string | undefined;
	setHydratedSavedId: (id: string) => void;
	setState: Dispatch<SetStateAction<ReportBuilderState>>;
	state: ReportBuilderState;
}) {
	const { t } = useTranslation("time-tracking");
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const {
		isNew,
		reportId,
		state,
		setState,
		setHydratedSavedId,
		groupSummaries,
		entries,
		groups,
		entriesTotalHours,
		groupsTotalHours,
		entriesTotalCount,
		onSnapshotStored,
	} = input;

	const saveMutation = useMutation({
		mutationFn: async () => {
			const title = state.title.trim() || t("reports.untitled");
			const payload = {
				title,
				notes: state.notes.trim() || null,
				filters: reportStateToSavedFilters(state),
				group_by: state.group_by,
			};
			if (isNew) {
				return createSavedReport(payload);
			}
			return updateSavedReport(reportId!, payload);
		},
		onSuccess: (report) => {
			void queryClient.invalidateQueries({ queryKey: timeTrackingKeys.reports });
			toast.success(t("reports.saved"));
			if (isNew) {
				navigate(timeTrackingPaths.reportDetail(report.id), { replace: true });
			} else {
				setState((prev) => ({
					...prev,
					title: report.title,
					notes: report.notes ?? "",
				}));
				setHydratedSavedId(report.id);
			}
		},
		onError: () => {
			toast.error(t("reports.saveFailed"));
		},
	});

	const snapshotMutation = useMutation({
		mutationFn: async (body: { as_of_date: string; version_label: string }) => {
			if (isNew || !reportId) {
				throw new Error(t("reports.storeSnapshotNeedsSave"));
			}
			return createSavedReportSnapshot(reportId, {
				version_label: body.version_label,
				as_of_date: body.as_of_date,
				payload: buildSnapshotPayload({
					state,
					entries,
					groups,
					groupSummaries,
					totalHours: state.report_type === "entries" ? (entriesTotalHours ?? 0) : (groupsTotalHours ?? 0),
					totalCount: entriesTotalCount,
				}),
			});
		},
		onSuccess: () => {
			toast.success(t("reports.storeSnapshotSuccess"));
			onSnapshotStored();
			void queryClient.invalidateQueries({
				queryKey: ["time-tracking", "report-snapshots", reportId],
			});
		},
		onError: (error) => {
			toast.error(error instanceof Error ? error.message : t("reports.storeSnapshotFailed"));
		},
	});

	return { saveMutation, snapshotMutation };
}
