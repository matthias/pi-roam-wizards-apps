import { ListTodo, Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { useNavigate, useSearchParams } from "../../../platform/router.tsx";
import { AdminListPagination } from "../../../ui-core/components/admin/list/admin-list-pagination.tsx";
import { AdminListTableView } from "../../../ui-core/components/admin/list/admin-list-table-view.tsx";
import { useListDisplayState } from "../../../ui-core/components/admin/list-preferences/use-list-display-state.ts";
import { DetailPageHeader } from "../../../ui-core/components/layout/detail-page-header.tsx";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "../../../ui-core/components/ui/alert-dialog.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "../../../ui-core/components/ui/empty.tsx";
import { useTableSelection } from "../../../ui-core/hooks/useTableSelection.ts";
import { cn } from "../../../ui-core/utils.ts";
import {
	useBulkDeleteTasksMutation,
	useBulkUpdateTasksMutation,
	useDeleteTaskMutation,
	useUpdateTasksListMutation,
} from "../complex-optimistic-mutations.ts";
import { TasksBulkEditDialog } from "../components/tasks-bulk-edit-dialog.tsx";
import type { TasksSortColumn } from "../components/tasks-display-dialog.tsx";
import { TasksGroupedList } from "../components/tasks-grouped-list.tsx";
import { TasksKanbanBoard } from "../components/tasks-kanban-board.tsx";
import { createTasksDisplayDefaults, getTasksListColumns } from "../components/tasks-list-columns.tsx";
import {
	getTasksGroupByOptions,
	TasksListFilterBar,
	type TasksListFilterState,
} from "../components/tasks-list-filter-bar.tsx";
import { TasksListTable } from "../components/tasks-list-table.tsx";
import { type TasksAssigneeKind, TasksToolbar } from "../components/tasks-toolbar.tsx";
import { useTasksTopbarActions } from "../hooks/use-tasks-topbar-actions.tsx";
import { tasksPaths } from "../lib/tasks-routes.ts";
import { getTasksToolbarLabels } from "../lib/tasks-toolbar-labels.ts";
import { buildAssigneeProfileMap, memberOptions, useTeamMembersCatalogQuery } from "../people.ts";
import { useProjectsMinimalQuery } from "../projects.ts";
import type { Task, TasksQueryParams, TaskUpdateInput } from "../src/schema/types.ts";
import { BUILTIN_TASK_STATUS_DEFINITIONS } from "../task-status-builtins.ts";
import { useTaskSettingsQuery, useTasksListQuery } from "../tasks-queries.ts";

const EMPTY_TASKS: Task[] = [];

export function TasksListPage() {
	const { t } = useTranslation("tasks");
	const navigate = useNavigate();
	const editable = isEditable("tasks");
	const [searchParams, setSearchParams] = useSearchParams();

	const displayDefaults = useMemo(() => createTasksDisplayDefaults(), []);
	const allListColumns = useMemo(() => getTasksListColumns(), []);

	const display = useListDisplayState<string, TasksSortColumn>({
		storageKey: "tasks-list",
		defaults: displayDefaults,
		validSortColumns: ["updated_at", "created_at", "title", "status", "identifier"],
		validViewModes: ["table", "kanban", "cards"],
	});
	const {
		viewMode,
		tableSize,
		columnVisibility,
		columnOrder,
		sortBy,
		sortOrder,
		setViewMode,
		setTableSize,
		setColumnVisibility,
		setColumnOrder,
		setSortBy,
		setSortOrder,
	} = display;

	const [search, setSearch] = useState("");
	const [filtersExpanded, setFiltersExpanded] = useState(false);
	const [filters, setFilters] = useState<TasksListFilterState>({
		groupBy: "status",
		status: "all",
		assignee: "all",
		priority: "all",
	});
	const [page, setPage] = useState(1);
	const [assigneeKind, setAssigneeKind] = useState<TasksAssigneeKind>("");

	const { openCreateTask, pageActions, topbarDialogs } = useTasksTopbarActions();

	useEffect(() => {
		if (searchParams.get("create") !== "1") {
			return;
		}
		openCreateTask(searchParams.get("assignee"));
		setSearchParams(
			(current) => {
				const next = new URLSearchParams(current);
				next.delete("assignee");
				next.delete("create");
				return next;
			},
			{ replace: true },
		);
	}, [openCreateTask, searchParams, setSearchParams]);

	const pageSize = viewMode === "kanban" || viewMode === "cards" ? 200 : 25;

	const listParams = useMemo<TasksQueryParams>(
		() => ({
			page,
			pageSize,
			search: search.trim() || undefined,
			status: filters.status === "all" ? undefined : filters.status,
			assigned_to: filters.assignee === "all" || filters.assignee === "unassigned" ? undefined : filters.assignee,
			assignee_kind: filters.assignee === "unassigned" ? "none" : assigneeKind || undefined,
			priority: filters.priority === "all" ? undefined : filters.priority,
			sortBy,
			sortOrder,
		}),
		[page, pageSize, search, filters.status, filters.assignee, filters.priority, assigneeKind, sortBy, sortOrder],
	);

	const tasksQuery = useTasksListQuery(listParams);
	const settingsQuery = useTaskSettingsQuery();
	const teamMembersCatalogQuery = useTeamMembersCatalogQuery();
	const taskStatusDefinitions = settingsQuery.data?.task_status_definitions ?? BUILTIN_TASK_STATUS_DEFINITIONS;
	const deleteMutation = useDeleteTaskMutation();
	const updateListMutation = useUpdateTasksListMutation(listParams);

	const tasks = tasksQuery.data?.data ?? EMPTY_TASKS;
	const total = tasksQuery.data?.total ?? 0;
	const totalPages = Math.max(1, Math.ceil(total / pageSize));
	const isLoading = tasksQuery.isLoading && !tasksQuery.data;
	const error = tasksQuery.error
		? tasksQuery.error instanceof Error
			? tasksQuery.error.message
			: t("list.loadFailed")
		: null;

	const selection = useTableSelection({ items: tasks });
	const { selectedIds, handleSelectAll, handleSelectOne, clearSelection } = selection;

	const [bulkEditOpen, setBulkEditOpen] = useState(false);
	const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
	const bulkUpdateMutation = useBulkUpdateTasksMutation();
	const bulkDeleteMutation = useBulkDeleteTasksMutation();

	const handleBulkEditSubmit = useCallback(
		async (input: TaskUpdateInput) => {
			const taskIds = Array.from(selectedIds);
			if (taskIds.length === 0) {
				return;
			}

			try {
				await bulkUpdateMutation.mutateAsync({ taskIds, input });
				toast.success(t("list.bulkUpdateSuccess"));
				clearSelection();
			} catch {
				toast.error(t("list.bulkUpdateFailed"));
			}
		},
		[selectedIds, bulkUpdateMutation, clearSelection, t],
	);

	const handleBulkDelete = useCallback(async () => {
		const taskIds = Array.from(selectedIds);
		if (taskIds.length === 0) {
			return;
		}

		try {
			await bulkDeleteMutation.mutateAsync(taskIds);
			toast.success(t("list.bulkDeleteSuccess"));
			clearSelection();
			setBulkDeleteOpen(false);
		} catch {
			toast.error(t("list.bulkDeleteFailed"));
		}
	}, [selectedIds, bulkDeleteMutation, clearSelection, t]);

	const bulkActions = editable && selectedIds.size > 0 && (
		<>
			<Button className="gap-1.5" onClick={() => setBulkEditOpen(true)} size="sm" variant="outline">
				<Pencil className="h-3.5 w-3.5" />
				{t("list.editSelected", { count: selectedIds.size })}
			</Button>
			<Button
				className="gap-1.5 text-destructive hover:text-destructive"
				onClick={() => setBulkDeleteOpen(true)}
				size="sm"
				variant="outline"
			>
				<Trash2 className="h-3.5 w-3.5" />
				{t("list.deleteSelected")}
			</Button>
		</>
	);

	const projectsCatalogQuery = useProjectsMinimalQuery();
	const projectsEnabled = projectsCatalogQuery.isSuccess;
	const projectTitleById = useMemo(
		() => new Map((projectsCatalogQuery.data ?? []).map((p) => [p.id, p.title])),
		[projectsCatalogQuery.data],
	);
	const assigneeProfiles = useMemo(
		() => buildAssigneeProfileMap(teamMembersCatalogQuery.data ?? []),
		[teamMembersCatalogQuery.data],
	);
	const listColumns = useMemo(
		() => (projectsEnabled ? allListColumns : allListColumns.filter((column) => column.key !== "project")),
		[allListColumns, projectsEnabled],
	);

	const labels = useMemo(() => getTasksToolbarLabels(t, total, selectedIds.size), [t, total, selectedIds.size]);

	const columnOptions = useMemo(
		() =>
			listColumns.map((column) => ({
				key: column.key,
				label: column.labelKey ? t(column.labelKey.replace(/^tasks:/, "")) : column.label,
				icon: column.icon,
			})),
		[listColumns, t],
	);

	const sortOptions = useMemo(
		() =>
			[
				{ value: "updated_at", label: labels.sortByUpdatedAt },
				{ value: "created_at", label: labels.sortByCreatedAt },
				{ value: "title", label: labels.sortByTitle },
				{ value: "status", label: labels.sortByStatus },
				{ value: "identifier", label: labels.sortByIdentifier },
			] as const,
		[labels],
	);

	useEffect(() => {
		setPage(1);
	}, [search, filters, sortBy, sortOrder, viewMode, assigneeKind]);

	const breadcrumbs = useMemo(() => [{ label: t("sidebar.tasks") }], [t]);

	usePageConfig({
		...(editable ? { actions: pageActions } : {}),
		breadcrumbs,
		count: total,
		contentStackBackground: "paper",
	});

	const handleSearchChange = useCallback((value: string) => {
		setSearch(value);
	}, []);

	const handleFiltersChange = useCallback((next: TasksListFilterState) => {
		setFilters(next);
	}, []);

	const handleTaskClick = useCallback(
		(task: Task) => {
			navigate(tasksPaths.taskDetail(task.id));
		},
		[navigate],
	);

	const handleTaskEdit = useCallback(
		(task: Task) => {
			navigate(tasksPaths.taskDetail(task.id));
		},
		[navigate],
	);

	const handleTaskDelete = useCallback(
		async (taskId: string) => {
			try {
				await deleteMutation.mutateAsync(taskId);
			} catch {
				toast.error(t("list.deleteFailed"));
			}
		},
		[deleteMutation, t],
	);

	const handleAddTask = useCallback(() => {
		openCreateTask();
	}, [openCreateTask]);

	const handleTaskStatusChange = useCallback(
		async (taskId: string, status: string) => {
			try {
				await updateListMutation.mutateAsync({
					taskId,
					input: { status },
				});
			} catch {
				toast.error(t("list.statusUpdateFailed"));
			}
		},
		[t, updateListMutation],
	);

	const hasActiveFilters =
		filters.status !== "all" || filters.assignee !== "all" || filters.priority !== "all" || assigneeKind !== "";

	const assigneeOptions = useMemo(
		() =>
			memberOptions(teamMembersCatalogQuery.data ?? []).map(({ value, label }) => ({
				id: value,
				name: label,
			})),
		[teamMembersCatalogQuery.data],
	);

	const groupByOptions = useMemo(() => getTasksGroupByOptions(t, projectsEnabled), [projectsEnabled, t]);

	const showGroupedEmpty =
		viewMode === "cards" && !(isLoading || error) && tasks.length === 0 && !search.trim() && !hasActiveFilters;

	const showGroupedNoResults =
		viewMode === "cards" && !(isLoading || error) && tasks.length === 0 && (search.trim() || hasActiveFilters);

	return (
		<div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
			<div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto">
				<div
					className={cn(
						"flex w-full flex-col p-page pb-10",
						viewMode === "kanban" ? "min-h-0 flex-1" : "max-w-5xl",
					)}
				>
					<div className="space-y-2">
						<TasksToolbar
							assigneeKind={assigneeKind}
							bulkActions={bulkActions}
							clearSelectionLabel={t("list.clearSelection")}
							columnOrder={columnOrder}
							columns={[...columnOptions]}
							columnVisibility={columnVisibility}
							filtersExpanded={filtersExpanded}
							groupBy={filters.groupBy}
							groupByOptions={groupByOptions}
							hasActiveFilters={hasActiveFilters}
							labels={labels}
							onAssigneeKindChange={setAssigneeKind}
							onClearSelection={clearSelection}
							onFiltersToggle={() => setFiltersExpanded((prev) => !prev)}
							onGroupByChange={(groupBy) => setFilters((current) => ({ ...current, groupBy }))}
							onSearchChange={handleSearchChange}
							searchQuery={search}
							selectedCount={selectedIds.size}
							setColumnOrder={setColumnOrder}
							setColumnVisibility={setColumnVisibility}
							setSortBy={setSortBy}
							setSortOrder={setSortOrder}
							setTableSize={setTableSize}
							setViewMode={setViewMode}
							sortBy={sortBy}
							sortOptions={[...sortOptions]}
							sortOrder={sortOrder}
							tableSize={tableSize}
							viewMode={viewMode}
						/>
						<TasksListFilterBar
							assigneeOptions={assigneeOptions}
							filtersExpanded={filtersExpanded}
							hasActiveChipFilters={hasActiveFilters}
							onChange={handleFiltersChange}
							statusOptions={taskStatusDefinitions}
							value={filters}
						/>
					</div>

					<div className={cn("mt-6", viewMode === "kanban" && "min-h-0 flex-1")}>
						{isLoading ? <p className="wizards-late text-muted-foreground text-sm">…</p> : null}

						{!isLoading && error ? (
							<div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-destructive text-sm">
								{error}
							</div>
						) : null}

						{!(isLoading || error) && tasks.length === 0 && viewMode !== "cards" ? (
							<Empty>
								<EmptyHeader>
									<EmptyMedia variant="icon">
										<ListTodo className="h-12 w-12" />
									</EmptyMedia>
									<EmptyTitle>
										{search.trim() || hasActiveFilters ? t("list.noSearchResults") : t("list.empty")}
									</EmptyTitle>
									<EmptyDescription>{t("list.emptyDescription")}</EmptyDescription>
								</EmptyHeader>
								<EmptyContent>
									{search.trim() || hasActiveFilters ? (
										<button
											className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted/50"
											onClick={() => {
												setSearch("");
												setFilters({
													groupBy: filters.groupBy,
													status: "all",
													assignee: "all",
													priority: "all",
												});
											}}
											type="button"
										>
											{t("list.clearSearch")}
										</button>
									) : !editable ? null : (
										<button
											className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted/50"
											onClick={() => handleAddTask()}
											type="button"
										>
											{t("list.newTask")}
										</button>
									)}
								</EmptyContent>
							</Empty>
						) : null}

						{!(isLoading || error) && tasks.length > 0 && viewMode === "table" && (
							<AdminListTableView
								bottomFade
								pagination={{
									nextLabel: t("list.next"),
									onNext: () => setPage((prev) => Math.min(totalPages, prev + 1)),
									onPrevious: () => setPage((prev) => Math.max(1, prev - 1)),
									page,
									pageOfLabel: t("list.pageOf", { page, totalPages }),
									previousLabel: t("list.previous"),
									totalPages,
								}}
								scrollClassName={filters.groupBy === "none" ? undefined : "rounded-lg"}
								stickyHeaderShadow
								transparent={filters.groupBy !== "none"}
							>
								<TasksListTable
									assigneeProfiles={assigneeProfiles}
									columnOrder={columnOrder}
									columns={listColumns}
									columnVisibility={columnVisibility}
									groupBy={filters.groupBy}
									{...(editable ? { onDelete: handleTaskDelete, onEdit: handleTaskEdit } : {})}
									onRowClick={handleTaskClick}
									onSelectAll={handleSelectAll}
									onSelectOne={handleSelectOne}
									projectTitleById={projectTitleById}
									selectedIds={selectedIds}
									tableSize={tableSize ?? "normal"}
									taskStatusDefinitions={taskStatusDefinitions}
									tasks={tasks}
								/>
							</AdminListTableView>
						)}

						{!(isLoading || error) && tasks.length > 0 && viewMode === "kanban" && (
							<TasksKanbanBoard
								assigneeProfiles={assigneeProfiles}
								listParams={listParams}
								onTaskClick={handleTaskClick}
								{...(editable ? { onTaskDelete: handleTaskDelete, onTaskEdit: handleTaskEdit } : {})}
								statusColumns={taskStatusDefinitions}
								tasks={tasks}
							/>
						)}

						{!(isLoading || error) && viewMode === "cards" && tasks.length > 0 ? (
							<TasksGroupedList
								assigneeProfiles={assigneeProfiles}
								groupBy={filters.groupBy}
								onTaskClick={handleTaskClick}
								{...(editable
									? {
											onTaskDelete: handleTaskDelete,
											onTaskEdit: handleTaskEdit,
											onTaskStatusChange: handleTaskStatusChange,
										}
									: {})}
								projectTitleById={projectTitleById}
								taskStatusDefinitions={taskStatusDefinitions}
								tasks={tasks}
							/>
						) : null}

						{showGroupedEmpty || showGroupedNoResults ? (
							<Empty>
								<EmptyHeader>
									<EmptyMedia variant="icon">
										<ListTodo className="h-12 w-12" />
									</EmptyMedia>
									<EmptyTitle>
										{search.trim() || hasActiveFilters ? t("list.noSearchResults") : t("list.empty")}
									</EmptyTitle>
									<EmptyDescription>{t("list.emptyDescription")}</EmptyDescription>
								</EmptyHeader>
								<EmptyContent>
									{search.trim() || hasActiveFilters ? (
										<button
											className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted/50"
											onClick={() => {
												setSearch("");
												setFilters({
													groupBy: filters.groupBy,
													status: "all",
													assignee: "all",
													priority: "all",
												});
											}}
											type="button"
										>
											{t("list.clearSearch")}
										</button>
									) : !editable ? null : (
										<button
											className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted/50"
											onClick={() => handleAddTask()}
											type="button"
										>
											{t("list.newTask")}
										</button>
									)}
								</EmptyContent>
							</Empty>
						) : null}

						{!(isLoading || error) && tasks.length > 0 && viewMode === "cards" ? (
							<AdminListPagination
								nextLabel={t("list.next")}
								onNext={() => setPage((prev) => Math.min(totalPages, prev + 1))}
								onPrevious={() => setPage((prev) => Math.max(1, prev - 1))}
								page={page}
								pageOfLabel={t("list.pageOf", { page, totalPages })}
								previousLabel={t("list.previous")}
								totalPages={totalPages}
							/>
						) : null}
					</div>
				</div>
			</div>

			{topbarDialogs}

			<TasksBulkEditDialog
				onClose={() => setBulkEditOpen(false)}
				onSubmit={handleBulkEditSubmit}
				open={bulkEditOpen}
				selectedCount={selectedIds.size}
				taskStatusDefinitions={taskStatusDefinitions}
				teamMembersCatalog={teamMembersCatalogQuery.data ?? []}
				teamMembersLoading={teamMembersCatalogQuery.isLoading}
			/>

			<AlertDialog onOpenChange={setBulkDeleteOpen} open={bulkDeleteOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{t("list.bulkDeleteConfirmTitle")}</AlertDialogTitle>
						<AlertDialogDescription>
							{t("list.bulkDeleteConfirmDescription", {
								count: selectedIds.size,
							})}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={bulkDeleteMutation.isPending}>
							{t("list.bulkDeleteCancel")}
						</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
							disabled={bulkDeleteMutation.isPending}
							onClick={(event) => {
								event.preventDefault();
								void handleBulkDelete();
							}}
						>
							{t("list.bulkDeleteAction")}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
