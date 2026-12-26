import { FolderPlus, Plus, Trash2 } from "lucide-react";
import { Fragment, useCallback, useMemo, useState } from "react";
import { PROJECT_TABLE } from "../../../../logic/import-projects.ts";
import { isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { AddButton } from "../../../platform/import.tsx";
import { usePageConfig } from "../../../platform/index.tsx";
import { recordsOf } from "../../../platform/records.ts";
import { useNavigate } from "../../../platform/router.tsx";
import { AdminListCardsView } from "../../../ui-core/components/admin/list/admin-list-cards-view.tsx";
import {
	AdminListGroupHeader,
	AdminListGroupPill,
} from "../../../ui-core/components/admin/list/admin-list-group-header.tsx";
import { AdminListPagination } from "../../../ui-core/components/admin/list/admin-list-pagination.tsx";
import { AdminListTableView } from "../../../ui-core/components/admin/list/admin-list-table-view.tsx";
import { useListDisplayState } from "../../../ui-core/components/admin/list-preferences/use-list-display-state.ts";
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
import { useTeamMembersCatalogQuery } from "../../tasks/people.ts";
import type { ProjectListItem } from "../api.ts";
import { ProjectCreateModal } from "../components/project-create-modal.tsx";
import { ProjectListFilterBar } from "../components/project-list-filter-bar.tsx";
import {
	hasActiveProjectListChipFilters,
	hasActiveProjectListFilters,
	type ProjectListFilterState,
} from "../components/project-list-filters.ts";
import { ProjectsCards } from "../components/projects-cards.tsx";
import { ProjectsDeleteConfirmDialog } from "../components/projects-delete-confirm-dialog.tsx";
import {
	type ProjectsColumnVisibility,
	type ProjectsSortColumn,
	ProjectsTableToolbar,
} from "../components/projects-display-dialog.tsx";
import { ProjectsTable } from "../components/projects-table.tsx";
import { useProjectsRootCrumb } from "../hooks/use-projects-root-crumb.ts";
import { buildProjectsListGroups } from "../lib/project-list-grouping.ts";
import type { ProjectTaskProgressSummary } from "../lib/project-task-progress.ts";
import { getProjectsToolbarLabels } from "../lib/projects-toolbar-labels.ts";
import { useDeleteProjectsMutation } from "../optimistic-mutations.ts";
import { useProjectsList, useProjectsTaskProgress } from "../queries.ts";

/** Stable fallback so `useEffect` deps are not a new [] every render while loading. */
const EMPTY_PROJECTS: ProjectListItem[] = [];

const NO_PROGRESS = new Map<string, ProjectTaskProgressSummary>();

const PROJECTS_DISPLAY_DEFAULTS = {
	viewMode: "table" as const,
	tableSize: "normal" as const,
	sortBy: "title" as ProjectsSortColumn,
	sortOrder: "asc" as const,
	pageSize: 25 as const,
	columnVisibility: {
		title: true,
		client: true,
		startDate: true,
		endDate: true,
		tasks: true,
		team: true,
	} satisfies ProjectsColumnVisibility,
	columnOrder: ["title", "client", "tasks", "startDate", "endDate", "team"] as (keyof ProjectsColumnVisibility)[],
};

export function ProjectsListPage() {
	const { t } = useTranslation("projects");
	const navigate = useNavigate();
	const [search, setSearch] = useState("");

	const display = useListDisplayState<keyof ProjectsColumnVisibility, ProjectsSortColumn>({
		storageKey: "projects",
		defaults: PROJECTS_DISPLAY_DEFAULTS,
		validSortColumns: ["title", "start_date", "end_date", "created_at"],
	});

	const { sortBy, sortOrder, viewMode, tableSize, pageSize, columnVisibility, columnOrder, setSortBy, setSortOrder } =
		display;

	const [page, setPage] = useState(1);
	const [createOpen, setCreateOpen] = useState(false);
	const [deletingId, setDeletingId] = useState<string | null>(null);
	const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
	const [filtersExpanded, setFiltersExpanded] = useState(false);
	const [filters, setFilters] = useState<ProjectListFilterState>({
		groupBy: "none",
	});
	const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
	const isGroupOpen = useCallback((id: string) => !collapsedGroups[id], [collapsedGroups]);
	const toggleGroup = useCallback((id: string) => setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] })), []);
	const grouped = filters.groupBy !== "none";

	const params = useMemo(
		() => ({
			page,
			pageSize,
			search: search.trim() || undefined,
			sortBy,
			sortOrder,
			client_id: filters.clientId,
			lead_id: filters.leadId,
		}),
		[page, pageSize, search, sortBy, sortOrder, filters.clientId, filters.leadId],
	);

	const projectsQuery = useProjectsList(params);
	const projects = projectsQuery.data?.data ?? EMPTY_PROJECTS;
	const editable = isEditable("projects");
	const teamMembersEnabled = !useTeamMembersCatalogQuery().isError;
	const tasksEnabled = recordsOf("tasks") !== undefined;
	const effectiveColumnVisibility = {
		...columnVisibility,
		team: columnVisibility.team && teamMembersEnabled,
		tasks: columnVisibility.tasks && tasksEnabled,
	};
	const effectiveColumnOrder = columnOrder.filter(
		(key) => (key !== "team" || teamMembersEnabled) && (key !== "tasks" || tasksEnabled),
	);
	const showTasksColumn = effectiveColumnVisibility.tasks;
	const projectIds = useMemo(() => projects.map((project) => project.id), [projects]);
	const taskProgressQuery = useProjectsTaskProgress(projectIds, showTasksColumn);
	const total = projectsQuery.data?.total ?? 0;
	const isLoading = projectsQuery.isLoading && !projectsQuery.data;
	const error = projectsQuery.error ? projectsQuery.error.message || t("detail.loadFailed") : null;

	const deleteMutation = useDeleteProjectsMutation();

	const totalPages = Math.max(1, Math.ceil(total / pageSize));
	const selection = useTableSelection({ items: projects });
	const { selectedIds, handleSelectAll, handleSelectOne, clearSelection } = selection;

	const rootCrumb = useProjectsRootCrumb();
	usePageConfig({
		breadcrumbs: useMemo(() => [rootCrumb], [rootCrumb]),
		count: total,
		actions: useMemo(
			() =>
				editable ? (
					<AddButton
						imports={{ app: "projects", takes: PROJECT_TABLE, what: t("menu.projects") }}
						label={t("list.addProject")}
						onAdd={() => setCreateOpen(true)}
					/>
				) : null,
			[editable, t],
		),
	});

	const handleSearchChange = useCallback((value: string) => {
		setPage(1);
		setSearch(value);
	}, []);

	const handleFiltersChange = useCallback((next: ProjectListFilterState) => {
		setPage(1);
		setFilters(next);
	}, []);

	const handleSortByChange = useCallback(
		(value: ProjectsSortColumn) => {
			setPage(1);
			display.setSortBy(value);
		},
		[display.setSortBy],
	);

	const handleSortOrderChange = useCallback(
		(value: "asc" | "desc") => {
			setPage(1);
			display.setSortOrder(value);
		},
		[display.setSortOrder],
	);

	const handlePageSizeChange = useCallback(
		(value: typeof pageSize) => {
			setPage(1);
			display.setPageSize(value);
		},
		[display.setPageSize],
	);

	const handleSortChange = useCallback(
		(column: ProjectsSortColumn) => {
			setPage(1);
			if (sortBy === column) {
				setSortOrder(sortOrder === "asc" ? "desc" : "asc");
			} else {
				setSortBy(column);
			}
		},
		[sortBy, sortOrder, setSortBy, setSortOrder],
	);

	const deleteProjects = async (ids: readonly string[], { deleteTasks }: { deleteTasks: boolean }) => {
		// What fails is said by the mutation.
		await deleteMutation.mutateAsync({ ids, deleteTasks }).then(clearSelection, () => {});
	};

	const bulkActions = editable && selectedIds.size > 0 && (
		<Button
			className="h-8 gap-1.5"
			disabled={deleteMutation.isPending}
			onClick={() => setBulkDeleteOpen(true)}
			size="sm"
			variant="destructive"
		>
			<Trash2 className="h-3.5 w-3.5" />
			{t("deleteSelected", { count: selectedIds.size })}
		</Button>
	);

	const filterToggleLabel = filtersExpanded ? t("filters.hideFilters") : t("filters.showFilters");
	const hasActiveChipFilters = hasActiveProjectListChipFilters(filters);
	const hasActiveFilters = hasActiveProjectListFilters(filters);

	const groupedProjects = useMemo(
		() => buildProjectsListGroups(projects, filters.groupBy, t("filters.ungrouped"), t),
		[projects, filters.groupBy, t],
	);

	return (
		<section className="flex h-full min-h-0 flex-col gap-3 overflow-hidden p-page">
			<div className="shrink-0 space-y-2">
				<ProjectsTableToolbar
					bulkActions={bulkActions}
					clearSelectionLabel={t("clearSelection")}
					columnOrder={effectiveColumnOrder}
					columnVisibility={effectiveColumnVisibility}
					filtersExpanded={filtersExpanded}
					filterToggleLabel={filterToggleLabel}
					groupBy={filters.groupBy}
					hasActiveChipFilters={hasActiveFilters}
					labels={getProjectsToolbarLabels(t, total, selectedIds.size)}
					onClearSelection={clearSelection}
					onFiltersToggle={() => setFiltersExpanded((open) => !open)}
					onGroupByChange={(groupBy) => handleFiltersChange({ ...filters, groupBy })}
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
					showTeamColumn={teamMembersEnabled}
					sortBy={sortBy}
					sortOrder={sortOrder}
					tableSize={tableSize}
					totalCount={total}
					viewMode={viewMode}
				/>
				<ProjectListFilterBar
					filtersExpanded={filtersExpanded}
					hasActiveChipFilters={hasActiveChipFilters}
					onChange={handleFiltersChange}
					value={filters}
				/>
			</div>

			<div className="flex min-h-0 flex-1 flex-col gap-3">
				{isLoading && (
					<div className="wizards-late ui-card-elevated overflow-hidden">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead className="w-10" />
									{effectiveColumnOrder
										.filter((k) => effectiveColumnVisibility[k])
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
										<TableCell className="w-10">
											<Skeleton className="h-4 w-4" />
										</TableCell>
										{effectiveColumnOrder
											.filter((k) => effectiveColumnVisibility[k])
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
				{!isLoading && error && (
					<div className="rounded-md border border-red-300/40 bg-red-100/10 p-3 text-red-700 text-sm">{error}</div>
				)}
				{!(isLoading || error) && projects.length === 0 && (
					<Empty>
						<EmptyHeader>
							<EmptyMedia variant="icon">
								<FolderPlus />
							</EmptyMedia>
							<EmptyTitle>{search.trim() ? t("list.noSearchResults") : t("list.noProjects")}</EmptyTitle>
							<EmptyDescription>
								{search.trim() ? t("list.noSearchResultsDescription") : t("list.noProjectsDescription")}
							</EmptyDescription>
						</EmptyHeader>
						<EmptyContent>
							{search.trim() ? (
								<Button onClick={() => handleSearchChange("")} variant="outline">
									{t("list.clearSearch")}
								</Button>
							) : !editable ? null : (
								<Button onClick={() => setCreateOpen(true)}>
									<Plus className="mr-1.5 h-3.5 w-3.5" />
									{t("list.addProject")}
								</Button>
							)}
						</EmptyContent>
					</Empty>
				)}

				{!(isLoading || error) && projects.length > 0 && viewMode === "table" && (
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
						scrollClassName={grouped ? "rounded-lg" : undefined}
						stickyHeaderShadow
						transparent={grouped}
					>
						<ProjectsTable
							columnOrder={effectiveColumnOrder}
							columnVisibility={effectiveColumnVisibility}
							grouped={grouped}
							groups={groupedProjects}
							isGroupOpen={isGroupOpen}
							{...(editable ? { onDelete: setDeletingId } : {})}
							onRowClick={(p) => navigate(`/mdl/projects/${p.id}`)}
							onSelectAll={handleSelectAll}
							onSelectOne={handleSelectOne}
							onSortChange={handleSortChange}
							onToggleGroup={toggleGroup}
							progressByProjectId={taskProgressQuery.data ?? NO_PROGRESS}
							selectedIds={selectedIds}
							showTeamMembers={teamMembersEnabled}
							sortBy={sortBy}
							sortOrder={sortOrder}
							tableSize={tableSize}
							taskProgressLoading={taskProgressQuery.isLoading}
						/>
					</AdminListTableView>
				)}

				{!(isLoading || error) && projects.length > 0 && viewMode === "cards" && (
					<AdminListCardsView bottomFade>
						<div className="flex flex-col gap-2">
							{groupedProjects.map((group) => {
								const open = grouped ? isGroupOpen(group.key) : true;
								return (
									<Fragment key={group.key}>
										{grouped && group.label ? (
											<AdminListGroupHeader
												count={`${group.projects.length}`}
												onToggle={() => toggleGroup(group.key)}
												open={open}
												toggleLabel={t("filters.toggleGroup")}
											>
												<AdminListGroupPill>{group.label}</AdminListGroupPill>
											</AdminListGroupHeader>
										) : null}
										{open ? (
											<div className={grouped ? "mb-2" : undefined}>
												<ProjectsCards
													onCardClick={(p) => navigate(`/mdl/projects/${p.id}`)}
													{...(editable ? { onDelete: setDeletingId } : {})}
													onSelectOne={handleSelectOne}
													projects={group.projects}
													selectedIds={selectedIds}
													showTeamMembers={teamMembersEnabled}
													tableSize={tableSize}
												/>
											</div>
										) : null}
									</Fragment>
								);
							})}
						</div>
					</AdminListCardsView>
				)}

				{!(isLoading || error) && (projects.length === 0 || viewMode === "cards") && (
					<AdminListPagination
						nextLabel={t("list.next")}
						onNext={() => setPage((prev) => Math.min(totalPages, prev + 1))}
						onPrevious={() => setPage((prev) => Math.max(1, prev - 1))}
						page={page}
						pageOfLabel={t("list.pageOf", { page, totalPages })}
						previousLabel={t("list.previous")}
						totalPages={totalPages}
					/>
				)}
			</div>

			<ProjectCreateModal
				onOpenChange={setCreateOpen}
				onCreated={(id) => navigate(`/mdl/projects/${id}`)}
				open={createOpen}
			/>

			<ProjectsDeleteConfirmDialog
				isDeleting={deleteMutation.isPending}
				onClose={() => setDeletingId(null)}
				onConfirm={(options) => deleteProjects(deletingId ? [deletingId] : [], options)}
				open={deletingId !== null}
				projectId={deletingId}
			/>

			<ProjectsDeleteConfirmDialog
				isDeleting={deleteMutation.isPending}
				onClose={() => setBulkDeleteOpen(false)}
				onConfirm={(options) => deleteProjects([...selectedIds], options)}
				open={bulkDeleteOpen}
				selectedCount={selectedIds.size}
			/>
		</section>
	);
}
