import type { ReportGroupBy } from "../api.ts";

export function getReportsToolbarLabels(t: (key: string, options?: Record<string, unknown>) => string, total: number) {
	const dimensionKeys: ReportGroupBy[] = [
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
	];
	const dimensionLabels = Object.fromEntries(
		dimensionKeys.map((key) => [key, t(`reports.dimensions.${key}`)]),
	) as Record<ReportGroupBy, string>;

	return {
		searchPlaceholder: t("reports.list.searchPlaceholder"),
		groupByFilterLabel: t("reports.list.groupByFilter"),
		groupByAll: t("reports.list.groupByAll"),
		display: t("reports.list.display"),
		paginationSummary: t("reports.list.paginationSummary", { total }),
		selectedSummary: undefined as string | undefined,
		sortByTitle: t("reports.list.sortByTitle"),
		sortByUpdatedAt: t("reports.list.sortByUpdatedAt"),
		sortByCreatedAt: t("reports.list.sortByCreatedAt"),
		ascending: t("reports.list.ascending"),
		descending: t("reports.list.descending"),
		compactView: t("reports.list.compactView"),
		tableView: t("reports.list.tableView"),
		cardsView: t("reports.list.cardsView"),
		viewModeGroup: t("reports.list.viewModeGroup"),
		sortBy: t("reports.list.sortBy"),
		displayedColumns: t("reports.list.displayedColumns"),
		hiddenInTable: t("reports.list.hiddenInTable"),
		showAll: t("reports.list.showAll"),
		hideAll: t("reports.list.hideAll"),
		noColumnsDisplayed: t("reports.list.noColumnsDisplayed"),
		itemsPerPage: t("reports.list.itemsPerPage"),
		toolbarMore: t("reports.list.toolbarMore"),
		title: t("reports.list.columns.title"),
		groupBy: t("reports.list.columns.groupBy"),
		updatedAt: t("reports.list.columns.updatedAt"),
		createdAt: t("reports.list.columns.createdAt"),
		dimensionLabels,
	};
}
