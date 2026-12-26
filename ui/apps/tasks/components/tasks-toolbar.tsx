import { Bot, Kanban, List, Rows2, SlidersHorizontal, User } from "lucide-react";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { DropdownMenu, DropdownMenuTrigger } from "../../../ui-core/components/ui/dropdown-menu.tsx";
import {
	ListFilterSelectTrigger,
	ListIconSegmentToggle,
	ListSearchInput,
	ListToolbarIconButton,
} from "../../../ui-core/components/ui/list-toolbar.tsx";
import {
	ListToolbar,
	ListToolbarActions,
	ListToolbarBulkActions,
	ListToolbarFilterToggle,
	ListToolbarIdleControls,
	ListToolbarMainArea,
	ListToolbarOverflowItem,
	ListToolbarSearch,
	ListToolbarSummary,
	useListToolbar,
} from "../../../ui-core/components/ui/list-toolbar-shell.tsx";
import { Select, SelectContent, SelectItem, SelectValue } from "../../../ui-core/components/ui/select.tsx";
import type { getTasksToolbarLabels } from "../lib/tasks-toolbar-labels.ts";
import type {
	TableSize,
	TaskColumnOption,
	TasksColumnVisibility,
	TasksSortColumn,
	TasksViewMode,
} from "./tasks-display-dialog.tsx";
import { TasksDisplayDialog } from "./tasks-display-dialog.tsx";
import type { TasksGroupBy } from "./tasks-list-filter-bar.tsx";

export type TasksAssigneeKind = "user" | "agent" | "";

interface TasksToolbarProps {
	assigneeKind?: TasksAssigneeKind;
	bulkActions?: React.ReactNode;
	clearSelectionLabel?: string;
	columnOrder: string[];
	columns: TaskColumnOption[];
	columnVisibility: TasksColumnVisibility;
	filtersExpanded: boolean;
	groupBy: TasksGroupBy;
	groupByOptions: { value: TasksGroupBy; label: string }[];
	hasActiveFilters: boolean;
	labels: ReturnType<typeof getTasksToolbarLabels>;
	onAssigneeKindChange?: (kind: TasksAssigneeKind) => void;
	onClearSelection?: () => void;
	onFiltersToggle: () => void;
	onGroupByChange: (groupBy: TasksGroupBy) => void;
	onSearchChange: (value: string) => void;
	searchQuery: string;
	selectedCount?: number;
	setColumnOrder: (order: string[]) => void;
	setColumnVisibility: (value: TasksColumnVisibility) => void;
	setSortBy: (column: TasksSortColumn) => void;
	setSortOrder: (order: "asc" | "desc") => void;
	setTableSize?: (size: TableSize) => void;
	setViewMode: (mode: TasksViewMode) => void;
	sortBy: TasksSortColumn;
	sortOptions: { value: TasksSortColumn; label: string }[];
	sortOrder: "asc" | "desc";
	tableSize?: TableSize;
	viewMode: TasksViewMode;
}

function TasksDisplayMenu(props: {
	groupBy: TasksGroupBy;
	groupByOptions: { value: TasksGroupBy; label: string }[];
	onGroupByChange: (groupBy: TasksGroupBy) => void;
	columnOrder: string[];
	columns: TaskColumnOption[];
	columnVisibility: TasksColumnVisibility;
	labels: ReturnType<typeof getTasksToolbarLabels>;
	setColumnOrder: (order: string[]) => void;
	setColumnVisibility: (value: TasksColumnVisibility) => void;
	setSortBy: (column: TasksSortColumn) => void;
	setSortOrder: (order: "asc" | "desc") => void;
	setTableSize?: (size: TableSize) => void;
	setViewMode: (mode: TasksViewMode) => void;
	sortBy: TasksSortColumn;
	sortOptions: { value: TasksSortColumn; label: string }[];
	sortOrder: "asc" | "desc";
	tableSize?: TableSize;
	viewMode: TasksViewMode;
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
			<TasksDisplayDialog
				columnOrder={props.columnOrder}
				columns={props.columns}
				columnVisibility={props.columnVisibility}
				groupBy={props.groupBy}
				groupByOptions={props.groupByOptions}
				onGroupByChange={props.onGroupByChange}
				labels={props.labels}
				setColumnOrder={props.setColumnOrder}
				setColumnVisibility={props.setColumnVisibility}
				setSortBy={props.setSortBy}
				setSortOrder={props.setSortOrder}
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

export function TasksToolbar({
	assigneeKind = "",
	onAssigneeKindChange,
	searchQuery,
	onSearchChange,
	groupBy,
	groupByOptions,
	onGroupByChange,
	labels,
	viewMode,
	setViewMode,
	tableSize,
	setTableSize,
	columnOrder,
	columnVisibility,
	setColumnOrder,
	setColumnVisibility,
	columns,
	sortBy,
	setSortBy,
	sortOptions,
	sortOrder,
	setSortOrder,
	filtersExpanded,
	onFiltersToggle,
	hasActiveFilters,
	bulkActions,
	selectedCount = 0,
	onClearSelection,
	clearSelectionLabel,
}: TasksToolbarProps) {
	const hasSelection = selectedCount > 0;

	return (
		<ListToolbar selectedCount={selectedCount}>
			<ListToolbarMainArea>
				<ListToolbarSearch>
					<ListSearchInput
						className="w-full pr-10"
						onChange={(e) => onSearchChange(e.target.value)}
						onOpenFilters={() => {
							if (!filtersExpanded) {
								onFiltersToggle();
							}
						}}
						placeholder={labels.searchPlaceholder}
						value={searchQuery}
						wrapperClassName="w-full"
					/>
					<ListToolbarFilterToggle
						active={filtersExpanded || hasActiveFilters}
						aria-label={labels.filters}
						aria-pressed={filtersExpanded}
						onClick={onFiltersToggle}
						showDot={hasActiveFilters}
					/>
				</ListToolbarSearch>
				{onAssigneeKindChange ? (
					<ListIconSegmentToggle<TasksAssigneeKind>
						allowDeselect
						aria-label={labels.filterByAssigneeKind}
						className="shrink-0"
						onChange={(next) => onAssigneeKindChange(next)}
						segments={[
							{ value: "user", label: labels.assigneeHuman, icon: User },
							{ value: "agent", label: labels.assigneeAgent, icon: Bot },
						]}
						value={assigneeKind}
					/>
				) : null}
				<ListToolbarSummary>{hasSelection ? labels.selectedSummary : labels.paginationSummary}</ListToolbarSummary>
			</ListToolbarMainArea>

			<ListToolbarActions moreLabel={labels.more}>
				<ListToolbarIdleControls>
					<ListToolbarOverflowItem>
						<TasksDisplayMenu
							columnOrder={columnOrder}
							columns={columns}
							columnVisibility={columnVisibility}
							groupBy={groupBy}
							groupByOptions={groupByOptions}
							labels={labels}
							onGroupByChange={onGroupByChange}
							setColumnOrder={setColumnOrder}
							setColumnVisibility={setColumnVisibility}
							setSortBy={setSortBy}
							setSortOrder={setSortOrder}
							setTableSize={setTableSize}
							setViewMode={setViewMode}
							sortBy={sortBy}
							sortOptions={sortOptions}
							sortOrder={sortOrder}
							tableSize={tableSize}
							viewMode={viewMode}
						/>
					</ListToolbarOverflowItem>
				</ListToolbarIdleControls>
				<ListToolbarBulkActions clearSelectionLabel={clearSelectionLabel ?? ""} onClearSelection={onClearSelection}>
					{bulkActions}
				</ListToolbarBulkActions>
			</ListToolbarActions>
		</ListToolbar>
	);
}
