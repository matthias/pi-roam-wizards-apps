import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { useQuery } from "../../../platform/query.ts";
import { useParams, useSearchParams } from "../../../platform/router.tsx";
import { DocSidebarLayout } from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar.tsx";
import { useDocSidebar } from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar-store.ts";
import { cn } from "../../../ui-core/utils.ts";
import { getSavedReport } from "../api.ts";
import { ReportDetailSheet } from "../components/reports/report-detail-sheet.tsx";
import { ReportSettingsPanel } from "../components/reports/report-settings-panel.tsx";
import { ReportSnapshotsDialog } from "../components/reports/report-snapshots-dialog.tsx";
import { ReportStoreSnapshotDialog } from "../components/reports/report-store-snapshot-dialog.tsx";
import { ReportMoreItems, ReportTopbarActions } from "../components/reports/report-topbar-actions.tsx";
import { useReportDetailCatalogs } from "../hooks/use-report-detail-catalogs.ts";
import { useReportDetailData } from "../hooks/use-report-detail-data.ts";
import { useReportDetailMutations } from "../hooks/use-report-detail-mutations.ts";
import { useReportDetailState } from "../hooks/use-report-detail-state.ts";
import { timeTrackingKeys } from "../hooks/use-time-tracking.ts";
import { buildExportTableFromLive } from "../lib/export-report.ts";
import { formatReportRange } from "../lib/format-report-range.ts";
import type { ReportBuilderState } from "../lib/report-url-state.ts";
import { timeTrackingPaths } from "../lib/time-tracking-routes.ts";

const REPORTS_DOC_SIDEBAR_KEY = "time-tracking.reports";

export function TimeTrackingReportDetailPage() {
	const { t, i18n } = useTranslation("time-tracking");
	const { reportId } = useParams<{ reportId: string }>();
	const isNew = reportId === "new" || !reportId;
	const [searchParams, setSearchParams] = useSearchParams();
	const sidebar = useDocSidebar(REPORTS_DOC_SIDEBAR_KEY);

	const savedQuery = useQuery({
		queryKey: [...timeTrackingKeys.reports, reportId],
		queryFn: ({ signal }) => getSavedReport(reportId!, signal),
		enabled: !isNew && Boolean(reportId),
	});

	const { state, setState, setHydratedSavedId } = useReportDetailState({
		isNew,
		savedReport: savedQuery.data,
		searchParams,
		setSearchParams,
	});

	const catalogs = useReportDetailCatalogs(state);
	const { entriesPage, setEntriesPage, entriesQuery, groupSummaries, summarizeQuery } = useReportDetailData(state);

	const [snapshotsOpen, setSnapshotsOpen] = useState(false);
	const [storeSnapshotOpen, setStoreSnapshotOpen] = useState(false);

	const { saveMutation, snapshotMutation } = useReportDetailMutations({
		isNew,
		reportId,
		state,
		setState,
		setHydratedSavedId,
		groupSummaries,
		entries: entriesQuery.data?.entries,
		groups: summarizeQuery.data?.groups,
		entriesTotalHours: entriesQuery.data?.total_hours,
		groupsTotalHours: summarizeQuery.data?.total_hours,
		entriesTotalCount: entriesQuery.data?.total_count,
		onSnapshotStored: () => setStoreSnapshotOpen(false),
	});

	const handleStateChange = useCallback(
		(next: ReportBuilderState) => {
			setState(next);
		},
		[setState],
	);

	const handleStoreSnapshot = useCallback(() => {
		if (isNew) {
			toast.message(t("reports.storeSnapshotNeedsSave"));
			return;
		}
		setStoreSnapshotOpen(true);
	}, [isNew, t]);

	const exportTable = useMemo(
		() =>
			buildExportTableFromLive({
				reportType: state.report_type,
				groupBy: state.group_by,
				groups: summarizeQuery.data?.groups,
				entries: entriesQuery.data?.entries,
				groupSummaries,
				showDescription: state.show_description,
				showDescriptionSummary: state.show_description_summary,
				locale: i18n.language,
				maps: {
					userNames: catalogs.userNames,
					projectTitles: catalogs.projectTitles,
					phaseTitles: catalogs.phaseTitles,
					taskTitles: catalogs.taskTitles,
					clientByProjectId: catalogs.clientByProjectId,
				},
				t,
			}),
		[
			state.report_type,
			state.group_by,
			state.show_description,
			state.show_description_summary,
			summarizeQuery.data?.groups,
			entriesQuery.data?.entries,
			groupSummaries,
			i18n.language,
			catalogs.userNames,
			catalogs.projectTitles,
			catalogs.phaseTitles,
			catalogs.taskTitles,
			catalogs.clientByProjectId,
			t,
		],
	);

	const selectedClientLabels = useMemo(() => state.client_names.filter(Boolean), [state.client_names]);

	const selectedProjectLabels = useMemo(() => {
		if (state.project_ids.length === 0) {
			return [];
		}
		const byId = new Map(catalogs.projectOptions.map((p) => [p.id, p.label]));
		return state.project_ids.map((id) => byId.get(id) ?? id).filter(Boolean);
	}, [catalogs.projectOptions, state.project_ids]);

	const displayTitle = state.title.trim() || (isNew ? t("reports.new") : t("reports.untitled"));

	const rangeLabel = formatReportRange(state.date_from, state.date_to, i18n.language);

	const breadcrumbs = useMemo(
		() => [
			{ label: t("menu"), to: timeTrackingPaths.root },
			{ label: t("sidebar.reports"), to: timeTrackingPaths.reports },
			{ label: displayTitle },
		],
		[t, displayTitle],
	);

	const actions = useMemo(
		() => (
			<ReportTopbarActions
				onSave={() => saveMutation.mutate()}
				saving={saveMutation.isPending}
				settingsStorageKey={REPORTS_DOC_SIDEBAR_KEY}
			/>
		),
		[saveMutation],
	);

	const inlineOpen = sidebar.mode === "inline" && sidebar.open;
	const maxW = inlineOpen ? "max-w-7xl" : "max-w-5xl";

	usePageConfig({
		breadcrumbs,
		actions,
		more: (
			<ReportMoreItems
				canSnapshot={!isNew}
				exportBaseName={displayTitle.replace(/\s+/g, "-").toLowerCase()}
				exportMeta={rangeLabel}
				exportTable={exportTable}
				exportTitle={displayTitle}
				onOpenSnapshots={() => setSnapshotsOpen(true)}
				onStoreSnapshot={handleStoreSnapshot}
			/>
		),
		contentStackBackground: "paper",
	});

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-hidden print:h-auto print:overflow-visible">
			<div className="min-h-0 flex-1 overflow-y-auto print:h-auto print:overflow-visible">
				<DocSidebarLayout
					className={cn("time-tracking-report-print p-page", maxW)}
					resizable
					sidebar={
						<ReportSettingsPanel
							clients={catalogs.clients}
							disciplines={catalogs.disciplines}
							onChange={handleStateChange}
							phases={catalogs.phaseOptions}
							projects={catalogs.projectOptions}
							state={state}
							tasks={catalogs.taskOptions}
							users={catalogs.userOptions}
						/>
					}
					sidebarLabel={t("reports.setupLabel")}
					storageKey={REPORTS_DOC_SIDEBAR_KEY}
				>
					<ReportDetailSheet
						clientByProjectId={catalogs.clientByProjectId}
						entries={entriesQuery.data?.entries ?? []}
						entriesError={entriesQuery.isError}
						entriesFetching={entriesQuery.isFetching}
						entriesLoading={entriesQuery.isLoading}
						entriesPage={entriesPage}
						entriesPageSize={entriesQuery.data?.page_size ?? 200}
						entriesTotalCount={entriesQuery.data?.total_count ?? 0}
						entriesTotalHours={entriesQuery.data?.total_hours ?? 0}
						groupSummaries={groupSummaries}
						groups={summarizeQuery.data?.groups ?? []}
						groupsError={summarizeQuery.isError}
						groupsLoading={summarizeQuery.isLoading}
						groupsTotalHours={summarizeQuery.data?.total_hours ?? 0}
						onEntriesPageChange={setEntriesPage}
						onNotesChange={(notes) => setState((prev) => ({ ...prev, notes }))}
						onTitleChange={(title) => setState((prev) => ({ ...prev, title }))}
						phaseTitles={catalogs.phaseTitles}
						projectTitles={catalogs.projectTitles}
						rangeLabel={rangeLabel}
						selectedClientLabels={selectedClientLabels}
						selectedProjectLabels={selectedProjectLabels}
						state={state}
						taskTitles={catalogs.taskTitles}
						userNames={catalogs.userNames}
					/>
				</DocSidebarLayout>
			</div>

			{!isNew && reportId ? (
				<ReportSnapshotsDialog
					maps={{
						userNames: catalogs.userNames,
						projectTitles: catalogs.projectTitles,
						phaseTitles: catalogs.phaseTitles,
						taskTitles: catalogs.taskTitles,
						clientByProjectId: catalogs.clientByProjectId,
					}}
					onOpenChange={setSnapshotsOpen}
					open={snapshotsOpen}
					reportId={reportId}
					reportTitle={displayTitle}
				/>
			) : null}

			<ReportStoreSnapshotDialog
				onOpenChange={setStoreSnapshotOpen}
				onSubmit={(input) => snapshotMutation.mutate(input)}
				open={storeSnapshotOpen}
				submitting={snapshotMutation.isPending}
			/>
		</div>
	);
}
