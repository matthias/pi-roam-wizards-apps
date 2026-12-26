import { FileBarChart, Plus, Trash2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { NewButton } from "../../../platform/new-button.tsx";
import { useMutation, useQuery, useQueryClient } from "../../../platform/query.ts";
import { useNavigate, useSearchParams } from "../../../platform/router.tsx";
import { AdminListCardsView } from "../../../ui-core/components/admin/list/admin-list-cards-view.tsx";
import { AdminListPagination } from "../../../ui-core/components/admin/list/admin-list-pagination.tsx";
import { AdminListTableView } from "../../../ui-core/components/admin/list/admin-list-table-view.tsx";
import { useListDisplayState } from "../../../ui-core/components/admin/list-preferences/use-list-display-state.ts";
import {
	TopbarActionLabel,
	topbarIconButtonClassName,
} from "../../../ui-core/components/layout/shell/topbar-action-label.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "../../../ui-core/components/ui/empty.tsx";
import { Skeleton } from "../../../ui-core/components/ui/skeleton.tsx";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "../../../ui-core/components/ui/table.tsx";
import { useTableSelection } from "../../../ui-core/hooks/useTableSelection.ts";
import { deleteSavedReports, listSavedReports, type ReportGroupBy } from "../api.ts";
import { ReportsCards } from "../components/reports/reports-cards.tsx";
import {
	REPORTS_LIST_DISPLAY_DEFAULTS,
	type ReportsColumnVisibility,
	type ReportsSortColumn,
	ReportsTableToolbar,
} from "../components/reports/reports-display-dialog.tsx";
import { ReportsTable } from "../components/reports/reports-table.tsx";
import { timeTrackingKeys } from "../hooks/use-time-tracking.ts";
import { getReportsToolbarLabels } from "../lib/reports-toolbar-labels.ts";
import { timeTrackingPaths } from "../lib/time-tracking-routes.ts";

const GROUP_BY_FILTER_VALUES = [
	"client",
	"project",
	"phase",
	"user",
	"discipline",
	"task",
	"day",
	"week",
	"month",
	"quarter",
] as const satisfies readonly ReportGroupBy[];

export function TimeTrackingReportsListPage() {
	const { t } = useTranslation("time-tracking");
	const navigate = useNavigate();
	const queryClient = useQueryClient();

	const [search, setSearch] = useState("");
	const [page, setPage] = useState(1);
	const [bulkDeleting, setBulkDeleting] = useState(false);
	const [searchParams, setSearchParams] = useSearchParams();
	const groupByFilter = GROUP_BY_FILTER_VALUES.find((value) => value === searchParams.get("group_by")) ?? null;
	const setGroupByFilter = useCallback(
		(value: ReportGroupBy | null) => setSearchParams(value ? { group_by: value } : {}, { replace: true }),
		[setSearchParams],
	);

	const display = useListDisplayState<keyof ReportsColumnVisibility, ReportsSortColumn>({
		storageKey: "time-tracking-reports",
		defaults: REPORTS_LIST_DISPLAY_DEFAULTS,
		validSortColumns: ["title", "updated_at", "created_at"],
	});

	const { sortBy, sortOrder, viewMode, tableSize, pageSize, columnVisibility, columnOrder, setSortBy, setSortOrder } =
		display;

	const listParams = useMemo(
		() => ({
			page,
			pageSize,
			search: search.trim() || undefined,
			sortBy,
			sortOrder,
			group_by: groupByFilter ?? undefined,
		}),
		[page, pageSize, search, sortBy, sortOrder, groupByFilter],
	);

	const reportsQuery = useQuery({
		queryKey: [...timeTrackingKeys.reports, "list", listParams] as const,
		queryFn: ({ signal }) => listSavedReports(listParams, signal),
	});

	const deleteMutation = useMutation({
		mutationFn: (ids: string[]) => deleteSavedReports(ids),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: timeTrackingKeys.reports });
		},
	});

	const reports = reportsQuery.data?.data ?? [];
	const total = reportsQuery.data?.total ?? 0;
	const isLoading = reportsQuery.isLoading && !reportsQuery.data;
	const error = reportsQuery.error
		? reportsQuery.error instanceof Error
			? reportsQuery.error.message
			: t("reports.loadFailed")
		: null;

	const selection = useTableSelection({ items: reports });
	const { selectedIds, handleSelectAll, handleSelectOne, clearSelection } = selection;
	const totalPages = Math.max(1, Math.ceil(total / pageSize));

	const breadcrumbs = useMemo(
		() => [
			{ label: t("menu"), to: timeTrackingPaths.root },
			{ label: t("sidebar.reports"), to: timeTrackingPaths.reports },
		],
		[t],
	);

	const actions = useMemo(
		() => <NewButton label={t("reports.new")} onClick={() => navigate(timeTrackingPaths.reportNew)} />,
		[navigate, t],
	);

	usePageConfig({
		breadcrumbs,
		actions,
		count: total,
	});

	const handleSearchChange = useCallback((value: string) => {
		setPage(1);
		setSearch(value);
	}, []);

	const handleSortByChange = useCallback(
		(value: ReportsSortColumn) => {
			setPage(1);
			display.setSortBy(value);
		},
		[display.setSortBy],
	);

	const handleSortOrderChange = useCallback(
		(value: "asc" | "desc") => {
			setPage(1);
			setSortOrder(value);
		},
		[setSortOrder],
	);

	const handleSortChange = useCallback(
		(column: ReportsSortColumn) => {
			setPage(1);
			if (sortBy === column) {
				setSortOrder(sortOrder === "asc" ? "desc" : "asc");
			} else {
				setSortBy(column);
			}
		},
		[sortBy, sortOrder, setSortBy, setSortOrder],
	);

	const handleGroupByFilterChange = useCallback(
		(value: ReportGroupBy | null) => {
			setPage(1);
			setGroupByFilter(value);
		},
		[setGroupByFilter],
	);

	const handlePageSizeChange = useCallback(
		(value: typeof pageSize) => {
			setPage(1);
			display.setPageSize(value);
		},
		[display.setPageSize],
	);

	const refetchList = useCallback(() => {
		void queryClient.invalidateQueries({ queryKey: timeTrackingKeys.reports });
	}, [queryClient]);

	const handleBulkDelete = useCallback(async () => {
		const ids = Array.from(selectedIds);
		if (ids.length === 0) {
			return;
		}
		setBulkDeleting(true);
		try {
			await deleteMutation.mutateAsync(ids);
			clearSelection();
		} finally {
			setBulkDeleting(false);
		}
	}, [selectedIds, clearSelection, deleteMutation]);

	const bulkActions = selectedIds.size > 0 && (
		<Button
			className="h-8 gap-1.5"
			disabled={bulkDeleting}
			onClick={() => void handleBulkDelete()}
			size="sm"
			variant="destructive"
		>
			<Trash2 className="h-3.5 w-3.5" />
			{t("reports.list.deleteSelected", { count: selectedIds.size })}
		</Button>
	);

	const toolbarLabels = useMemo(() => {
		const labels = getReportsToolbarLabels(t, total);
		if (selectedIds.size > 0) {
			labels.selectedSummary = t("reports.list.selectedSummary", {
				count: selectedIds.size,
			});
		}
		return labels;
	}, [t, total, selectedIds.size]);

	const hasActiveQuery = Boolean(search.trim() || groupByFilter);

	return (
		<section className="flex h-full min-h-0 flex-col gap-3 overflow-hidden p-page">
			<div className="shrink-0">
				<ReportsTableToolbar
					bulkActions={bulkActions}
					clearSelectionLabel={t("reports.list.clearSelection")}
					columnOrder={columnOrder}
					columnVisibility={columnVisibility}
					groupByFilter={groupByFilter}
					labels={toolbarLabels}
					onClearSelection={clearSelection}
					onGroupByFilterChange={handleGroupByFilterChange}
					onPageSizeChange={handlePageSizeChange}
					onSearchChange={handleSearchChange}
					onSortByChange={handleSortByChange}
					onSortOrderChange={handleSortOrderChange}
					pageSize={pageSize}
					searchQuery={search}
					selectedCount={selectedIds.size}
					setColumnOrder={display.setColumnOrder}
					setColumnVisibility={display.setColumnVisibility}
					setTableSize={display.setTableSize}
					setViewMode={display.setViewMode}
					sortBy={sortBy}
					sortOrder={sortOrder}
					tableSize={tableSize}
					viewMode={viewMode}
				/>
			</div>

			<div className="flex min-h-0 flex-1 flex-col gap-3">
				{isLoading && (
					<div className="wizards-late ui-card-elevated overflow-hidden">
						<Table>
							<TableHeader>
								<TableRow>
									{columnOrder
										.filter((k) => columnVisibility[k])
										.map((key) => (
											<TableHead key={key}>
												<Skeleton className="h-4 w-20" />
											</TableHead>
										))}
								</TableRow>
							</TableHeader>
							<TableBody>
								{Array.from({ length: 8 }, (_, i) => `skeleton-${i}`).map((rowKey) => (
									<TableRow key={rowKey}>
										{columnOrder
											.filter((k) => columnVisibility[k])
											.map((key) => (
												<TableCell key={key}>
													<Skeleton className={key === "title" ? "h-4 w-32" : "h-5 w-24"} />
												</TableCell>
											))}
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				)}

				{!(isLoading || error) && reports.length > 0 && viewMode === "table" && (
					<AdminListTableView
						pagination={{
							nextLabel: t("reports.list.next"),
							onNext: () => setPage((value) => Math.min(totalPages, value + 1)),
							onPrevious: () => setPage((value) => Math.max(1, value - 1)),
							page,
							pageOfLabel: t("reports.list.pageOf", { page, totalPages }),
							previousLabel: t("reports.list.previous"),
							totalPages,
						}}
					>
						<ReportsTable
							columnOrder={columnOrder}
							columnVisibility={columnVisibility}
							onDataChange={refetchList}
							onRowClick={(report) => navigate(timeTrackingPaths.reportDetail(report.id))}
							onSelectAll={handleSelectAll}
							onSelectOne={handleSelectOne}
							onSortChange={handleSortChange}
							reports={reports}
							selectedIds={selectedIds}
							sortBy={sortBy}
							sortOrder={sortOrder}
							tableSize={tableSize}
						/>
					</AdminListTableView>
				)}

				{!(isLoading || error) && reports.length > 0 && viewMode === "cards" && (
					<AdminListCardsView>
						<ReportsCards
							onCardClick={(report) => navigate(timeTrackingPaths.reportDetail(report.id))}
							reports={reports}
							tableSize={tableSize}
						/>
					</AdminListCardsView>
				)}

				{!isLoading && error && <p className="text-destructive text-sm">{error}</p>}

				{!(isLoading || error) && reports.length === 0 && (
					<div className="min-h-[400px]">
						<Empty className="border-none py-16">
							<EmptyHeader>
								<EmptyMedia variant="icon">
									<FileBarChart className="h-5 w-5" />
								</EmptyMedia>
								<EmptyTitle>
									{hasActiveQuery ? t("reports.list.noSearchResults") : t("reports.listEmptyTitle")}
								</EmptyTitle>
								<EmptyDescription>
									{hasActiveQuery
										? t("reports.list.noSearchResultsDescription")
										: t("reports.listEmptyDescription")}
								</EmptyDescription>
							</EmptyHeader>
							<EmptyContent>
								{hasActiveQuery ? (
									<Button
										onClick={() => {
											handleSearchChange("");
											setGroupByFilter(null);
										}}
										variant="outline"
									>
										{t("reports.list.clearFilters")}
									</Button>
								) : (
									<Button
										className="h-8 text-xs"
										onClick={() => navigate(timeTrackingPaths.reportNew)}
										size="sm"
										type="button"
									>
										{t("reports.new")}
									</Button>
								)}
							</EmptyContent>
						</Empty>
					</div>
				)}

				{!(isLoading || error) && (reports.length === 0 || viewMode === "cards") && (
					<AdminListPagination
						nextLabel={t("reports.list.next")}
						onNext={() => setPage((value) => Math.min(totalPages, value + 1))}
						onPrevious={() => setPage((value) => Math.max(1, value - 1))}
						page={page}
						pageOfLabel={t("reports.list.pageOf", { page, totalPages })}
						previousLabel={t("reports.list.previous")}
						totalPages={totalPages}
					/>
				)}
			</div>
		</section>
	);
}
