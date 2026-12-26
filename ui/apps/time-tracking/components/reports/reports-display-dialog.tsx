import { Calendar, FileBarChart, Layers, SlidersHorizontal } from "lucide-react";
import type { ReactNode } from "react";
import {
	type ColumnConfig,
	ListDisplayConfigurator,
	type SortOrder,
	type TableSize,
	type ViewMode,
} from "../../../../ui-core/components/admin/list-preferences/list-display-configurator.tsx";
import type { ListPageSize } from "../../../../ui-core/components/admin/list-preferences/list-page-size.ts";
import { Button } from "../../../../ui-core/components/ui/button.tsx";
import { DropdownMenu, DropdownMenuTrigger } from "../../../../ui-core/components/ui/dropdown-menu.tsx";
import {
	ListFilterSelectTrigger,
	ListSearchInput,
	ListToolbarIconButton,
} from "../../../../ui-core/components/ui/list-toolbar.tsx";
import {
	ListToolbar,
	ListToolbarActions,
	ListToolbarBulkActions,
	ListToolbarIdleControls,
	ListToolbarMainArea,
	ListToolbarOverflowItem,
	ListToolbarSearch,
	ListToolbarSummary,
	useListToolbar,
} from "../../../../ui-core/components/ui/list-toolbar-shell.tsx";
import { Select, SelectContent, SelectItem, SelectValue } from "../../../../ui-core/components/ui/select.tsx";
import type { ReportGroupBy } from "../../api.ts";

export interface ReportsColumnVisibility {
	createdAt: boolean;
	groupBy: boolean;
	title: boolean;
	updatedAt: boolean;
}

export type ReportsSortColumn = "title" | "updated_at" | "created_at";

export const REPORTS_LIST_DISPLAY_DEFAULTS = {
	viewMode: "table" as const,
	tableSize: "normal" as const,
	sortBy: "updated_at" as ReportsSortColumn,
	sortOrder: "desc" as const,
	pageSize: 25 as const,
	columnVisibility: {
		title: true,
		groupBy: true,
		updatedAt: true,
		createdAt: false,
	} satisfies ReportsColumnVisibility,
	columnOrder: ["title", "groupBy", "updatedAt", "createdAt"] as (keyof ReportsColumnVisibility)[],
};

const REPORT_GROUP_BY_OPTIONS: ReportGroupBy[] = [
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

interface ReportsTableToolbarProps {
	bulkActions?: ReactNode;
	clearSelectionLabel?: string;
	columnOrder: (keyof ReportsColumnVisibility)[];
	columnVisibility: ReportsColumnVisibility;
	groupByFilter: ReportGroupBy | null;
	labels: {
		ascending: string;
		cardsView: string;
		compactView: string;
		createdAt: string;
		descending: string;
		display: string;
		displayedColumns: string;
		groupBy: string;
		groupByAll: string;
		groupByFilterLabel: string;
		hideAll: string;
		hiddenInTable: string;
		itemsPerPage: string;
		noColumnsDisplayed: string;
		paginationSummary: string;
		searchPlaceholder: string;
		selectedSummary?: string;
		showAll: string;
		sortBy: string;
		sortByCreatedAt: string;
		sortByTitle: string;
		sortByUpdatedAt: string;
		tableView: string;
		title: string;
		toolbarMore?: string;
		updatedAt: string;
		dimensionLabels: Record<ReportGroupBy, string>;
	};
	onClearSelection?: () => void;
	onGroupByFilterChange: (value: ReportGroupBy | null) => void;
	onPageSizeChange: (value: ListPageSize) => void;
	onSearchChange: (value: string) => void;
	onSortByChange: (value: ReportsSortColumn) => void;
	onSortOrderChange: (value: SortOrder) => void;
	pageSize: ListPageSize;
	searchQuery: string;
	selectedCount?: number;
	setColumnOrder: (order: (keyof ReportsColumnVisibility)[]) => void;
	setColumnVisibility: (value: ReportsColumnVisibility) => void;
	setTableSize: (size: TableSize) => void;
	setViewMode: (mode: ViewMode) => void;
	sortBy: ReportsSortColumn;
	sortOrder: SortOrder;
	tableSize: TableSize;
	viewMode: ViewMode;
}

function ReportsDisplayMenu(props: {
	columnOrder: (keyof ReportsColumnVisibility)[];
	columnVisibility: ReportsColumnVisibility;
	columns: ColumnConfig<keyof ReportsColumnVisibility>[];
	labels: ReportsTableToolbarProps["labels"];
	onPageSizeChange: (value: ListPageSize) => void;
	onSortByChange: (value: ReportsSortColumn) => void;
	onSortOrderChange: (value: SortOrder) => void;
	pageSize: ListPageSize;
	setColumnOrder: (order: (keyof ReportsColumnVisibility)[]) => void;
	setColumnVisibility: (value: ReportsColumnVisibility) => void;
	setTableSize: (size: TableSize) => void;
	setViewMode: (mode: ViewMode) => void;
	sortBy: ReportsSortColumn;
	sortOptions: { value: ReportsSortColumn; label: string }[];
	sortOrder: SortOrder;
	tableSize: TableSize;
	viewMode: ViewMode;
}) {
	const { overflowPlacement } = useListToolbar();
	const inMenu = overflowPlacement === "menu";

	return (
		<DropdownMenu modal={false}>
			<DropdownMenuTrigger asChild>
				{inMenu ? (
					<Button
						aria-label={props.labels.display}
						className="h-9 w-full justify-start gap-1.5"
						size="sm"
						type="button"
						variant="ghost"
					>
						<SlidersHorizontal className="h-3.5 w-3.5" />
						{props.labels.display}
					</Button>
				) : (
					<ListToolbarIconButton aria-label={props.labels.display} type="button">
						<SlidersHorizontal />
					</ListToolbarIconButton>
				)}
			</DropdownMenuTrigger>
			<ListDisplayConfigurator<keyof ReportsColumnVisibility, ReportsSortColumn>
				columnOrder={props.columnOrder}
				columns={props.columns}
				columnVisibility={props.columnVisibility}
				labels={{
					table: props.labels.tableView,
					cards: props.labels.cardsView,
					compactView: props.labels.compactView,
					sortBy: props.labels.sortBy,
					ascending: props.labels.ascending,
					descending: props.labels.descending,
					displayedInTable: props.labels.displayedColumns,
					hiddenInTable: props.labels.hiddenInTable,
					showAll: props.labels.showAll,
					hideAll: props.labels.hideAll,
					noColumnsDisplayed: props.labels.noColumnsDisplayed,
					itemsPerPage: props.labels.itemsPerPage,
				}}
				pageSize={props.pageSize}
				setColumnOrder={props.setColumnOrder}
				setColumnVisibility={props.setColumnVisibility}
				setPageSize={props.onPageSizeChange}
				setSortBy={props.onSortByChange}
				setSortOrder={props.onSortOrderChange}
				setTableSize={props.setTableSize}
				setViewMode={props.setViewMode}
				sortBy={props.sortBy}
				sortOptions={props.sortOptions}
				sortOrder={props.sortOrder}
				tableSize={props.tableSize}
				viewMode={props.viewMode}
			/>
		</DropdownMenu>
	);
}

export function ReportsTableToolbar(props: ReportsTableToolbarProps) {
	const columns: ColumnConfig<keyof ReportsColumnVisibility>[] = [
		{ key: "title", label: props.labels.title, icon: FileBarChart },
		{ key: "groupBy", label: props.labels.groupBy, icon: Layers },
		{ key: "updatedAt", label: props.labels.updatedAt, icon: Calendar },
		{ key: "createdAt", label: props.labels.createdAt, icon: Calendar },
	];

	const sortOptions = [
		{ value: "title" as ReportsSortColumn, label: props.labels.sortByTitle },
		{
			value: "updated_at" as ReportsSortColumn,
			label: props.labels.sortByUpdatedAt,
		},
		{
			value: "created_at" as ReportsSortColumn,
			label: props.labels.sortByCreatedAt,
		},
	];

	const selectedCount = props.selectedCount ?? 0;
	const hasSelection = selectedCount > 0;
	const groupByValue = props.groupByFilter ?? "all";
	const groupByLabel = groupByValue === "all" ? props.labels.groupByAll : props.labels.dimensionLabels[groupByValue];

	return (
		<ListToolbar selectedCount={selectedCount}>
			<ListToolbarMainArea>
				<ListToolbarSearch>
					<ListSearchInput
						className="w-full"
						onChange={(event) => props.onSearchChange(event.target.value)}
						placeholder={props.labels.searchPlaceholder}
						value={props.searchQuery}
						wrapperClassName="w-full"
					/>
				</ListToolbarSearch>
				<Select
					onValueChange={(value) => props.onGroupByFilterChange(value === "all" ? null : (value as ReportGroupBy))}
					value={groupByValue}
				>
					<ListFilterSelectTrigger aria-label={props.labels.groupByFilterLabel} className="w-48">
						<SelectValue placeholder={props.labels.groupByFilterLabel}>{groupByLabel}</SelectValue>
					</ListFilterSelectTrigger>
					<SelectContent>
						<SelectItem value="all">{props.labels.groupByAll}</SelectItem>
						{REPORT_GROUP_BY_OPTIONS.map((dim) => (
							<SelectItem key={dim} value={dim}>
								{props.labels.dimensionLabels[dim]}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<ListToolbarSummary>
					{hasSelection && props.labels.selectedSummary
						? props.labels.selectedSummary
						: props.labels.paginationSummary}
				</ListToolbarSummary>
			</ListToolbarMainArea>

			<ListToolbarActions moreLabel={props.labels.toolbarMore ?? "More"}>
				<ListToolbarIdleControls>
					<ListToolbarOverflowItem>
						<ReportsDisplayMenu
							columnOrder={props.columnOrder}
							columns={columns}
							columnVisibility={props.columnVisibility}
							labels={props.labels}
							onPageSizeChange={props.onPageSizeChange}
							onSortByChange={props.onSortByChange}
							onSortOrderChange={props.onSortOrderChange}
							pageSize={props.pageSize}
							setColumnOrder={props.setColumnOrder}
							setColumnVisibility={props.setColumnVisibility}
							setTableSize={props.setTableSize}
							setViewMode={props.setViewMode}
							sortBy={props.sortBy}
							sortOptions={sortOptions}
							sortOrder={props.sortOrder}
							tableSize={props.tableSize}
							viewMode={props.viewMode}
						/>
					</ListToolbarOverflowItem>
				</ListToolbarIdleControls>
				<ListToolbarBulkActions
					clearSelectionLabel={props.clearSelectionLabel ?? ""}
					onClearSelection={props.onClearSelection}
				>
					{props.bulkActions}
				</ListToolbarBulkActions>
			</ListToolbarActions>
		</ListToolbar>
	);
}
