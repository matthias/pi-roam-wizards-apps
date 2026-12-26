import { PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { useCallback, useMemo, useState } from "react";
import { isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { showsRecord, useShownRecord } from "../../../platform/point.ts";
import { recordsOf } from "../../../platform/records.ts";
import { useParams } from "../../../platform/router.tsx";
import { DocSidebarLayout, DocSidebarToggle } from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar.tsx";
import { useDocSidebar } from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar-store.ts";
import { Tabs } from "../../../ui-core/components/ui/tabs.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { useCreateTaskMutation } from "../../tasks/complex-optimistic-mutations.ts";
import { NewTaskDialog } from "../../tasks/components/new-task-dialog.tsx";
import { type TeamMemberCatalogRow, useTeamMembersCatalogQuery } from "../../tasks/people.ts";
import { BUILTIN_TASK_STATUS_DEFINITIONS } from "../../tasks/task-status-builtins.ts";
import { useTaskSettingsQuery } from "../../tasks/tasks-queries.ts";
import type { ProjectPhase } from "../api.ts";
import { PhaseDeleteDialog } from "../components/phase-delete-dialog.tsx";
import { ProjectDetailHeader } from "../components/project-detail-header.tsx";
import { ProjectDetailSkeleton } from "../components/project-detail-skeleton.tsx";
import { ProjectNotesTab } from "../components/project-notes-tab.tsx";
import { ProjectPlanningTab } from "../components/project-planning-tab.tsx";
import { ProjectSettingsPanel } from "../components/project-settings-panel.tsx";
import { ProjectTabsConfigDialog } from "../components/project-tabs-config-dialog.tsx";
import { ProjectTeamMembersSection } from "../components/project-team-members-section.tsx";
import { ProjectTimeplanSection } from "../components/project-timeplan-section.tsx";
import { TaskPanel } from "../components/task-panel.tsx";
import { useProjectDetailHandlers } from "../hooks/use-project-detail-handlers.ts";
import { DEFAULT_ENABLED_TABS, projectTabs, useProjectTabs } from "../hooks/use-project-tabs.ts";
import { useProjectsRootCrumb } from "../hooks/use-projects-root-crumb.ts";
import { PROJECT_NOTES_SIDEBAR_KEY, PROJECT_SETTINGS_SIDEBAR_KEY } from "../lib/project-settings-sidebar.ts";
import {
	useCreateProjectPhaseMutation,
	useDeleteProjectTaskMutation,
	useUpdateProjectDetailMutation,
	useUpdateProjectPhaseMutation,
	useUpdateProjectTaskMutation,
	useUploadProjectCoverMutation,
} from "../optimistic-mutations.ts";
import { useProjectQuery } from "../queries.ts";

const NOBODY: TeamMemberCatalogRow[] = [];

export function ProjectDetailPage() {
	const { id = "" } = useParams<{ id: string }>();
	const { t, i18n } = useTranslation("projects");
	const editable = isEditable("projects");
	const showTasks = recordsOf("tasks") !== undefined;
	const tasksEditable = isEditable("tasks");

	const [phaseToDelete, setPhaseToDelete] = useState<ProjectPhase | null>(null);
	const [addedPhaseId, setAddedPhaseId] = useState<string | null>(null);
	const [openTaskId, setOpenTaskId] = useState<string | null>(null);
	const [addTaskPhaseId, setAddTaskPhaseId] = useState<string | null>(null);
	const [newTaskOpen, setNewTaskOpen] = useState(false);
	const [openTabsConfig, setOpenTabsConfig] = useState(false);
	const settingsSidebar = useDocSidebar(PROJECT_SETTINGS_SIDEBAR_KEY);
	const notesSidebar = useDocSidebar(PROJECT_NOTES_SIDEBAR_KEY);

	const peopleQuery = useTeamMembersCatalogQuery();
	const people = peopleQuery.data ?? NOBODY;
	const hasPeople = !peopleQuery.isError;
	const taskStatusDefinitions =
		useTaskSettingsQuery().data?.task_status_definitions ?? BUILTIN_TASK_STATUS_DEFINITIONS;

	const projectQuery = useProjectQuery(id);
	const project = projectQuery.data;
	useShownRecord("project", project?.id);

	const createPhaseMutation = useCreateProjectPhaseMutation(id);
	const updatePhaseMutation = useUpdateProjectPhaseMutation(id);
	const updateProjectMutation = useUpdateProjectDetailMutation(id);
	const uploadCoverMutation = useUploadProjectCoverMutation(id);
	const createTaskMutation = useCreateTaskMutation();
	const updateTaskMutation = useUpdateProjectTaskMutation(id);
	const deleteTaskMutation = useDeleteProjectTaskMutation(id);
	const { activeTask, handleDragEnd, handleDragStart, handlePhaseDelete } = useProjectDetailHandlers({ id, project });

	// Stable identity: the dialog resets its form when this prop changes.
	const projectTitle = project?.title;
	const newTaskProject = useMemo(
		() => (projectTitle === undefined ? null : { id, title: projectTitle }),
		[id, projectTitle],
	);

	const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

	const { activeTab, setActiveTab } = useProjectTabs();
	const enabledTabs = project?.enabled_tabs ?? DEFAULT_ENABLED_TABS;
	const allTabs = projectTabs(project?.timeplan_enabled ?? true);
	const visibleTabs = allTabs
		.filter((tab) => tab.required || enabledTabs.includes(tab.id))
		.sort((a, b) => (a.required || b.required ? 0 : enabledTabs.indexOf(a.id) - enabledTabs.indexOf(b.id)));
	const shownTab = visibleTabs.some((tab) => tab.id === activeTab) ? activeTab : "planning";

	// The sidebar belongs to the tab: the settings beside the overview, the pages beside the notes.
	const tabSidebar =
		shownTab === "planning"
			? {
					key: PROJECT_SETTINGS_SIDEBAR_KEY,
					label: t("detail.projectSettings.title"),
					state: settingsSidebar,
				}
			: shownTab === "notes"
				? {
						key: PROJECT_NOTES_SIDEBAR_KEY,
						label: t("detail.notes.pages"),
						state: notesSidebar,
					}
				: null;
	const sidebarInlineOpen = tabSidebar?.state.mode === "inline" && tabSidebar.state.open;
	const sidebarKey = tabSidebar?.key;
	const sidebarLabel = tabSidebar?.label;

	const rootCrumb = useProjectsRootCrumb();
	usePageConfig({
		breadcrumbs: useMemo(() => [rootCrumb, { label: projectTitle ?? "…" }], [rootCrumb, projectTitle]),
		actions: useMemo(
			() => (sidebarKey && sidebarLabel ? <DocSidebarToggle label={sidebarLabel} storageKey={sidebarKey} /> : null),
			[sidebarKey, sidebarLabel],
		),
	});

	const createPhase = createPhaseMutation.mutateAsync;
	const handlePhaseCreate = useCallback(async (title: string) => (await createPhase({ title })).id, [createPhase]);
	const updatePhase = updatePhaseMutation.mutate;
	const handlePhaseTitleUpdate = useCallback(
		(phaseId: string, title: string) => updatePhase({ patch: { title }, phaseId }),
		[updatePhase],
	);
	const handlePhaseUpdate = useCallback(
		(phaseId: string, start_date: string | null, end_date: string | null) =>
			updatePhase({ patch: { end_date, start_date }, phaseId }),
		[updatePhase],
	);

	if (projectQuery.isError) {
		return <p className="p-page text-destructive text-sm">{projectQuery.error.message || t("detail.loadFailed")}</p>;
	}
	if (project === undefined) {
		return <ProjectDetailSkeleton />;
	}
	if (project === null) {
		return <p className="p-page text-muted-foreground text-sm">{t("detail.notFound")}</p>;
	}

	const dateLocale = i18n.language.startsWith("de") ? "de" : "en";
	const openTaskCount = [...project.general_tasks, ...project.phases.flatMap((phase) => phase.tasks)].filter(
		({ status }) => status !== "done" && status !== "cancelled",
	).length;
	const addPhase = async () => setAddedPhaseId(await handlePhaseCreate(t("detail.timeline.newPhase")));
	const addTask = (phaseId: string | null) => {
		setAddTaskPhaseId(phaseId);
		setNewTaskOpen(true);
	};
	const deleteTask = (taskId: string) => {
		deleteTaskMutation.mutate(taskId);
		setOpenTaskId(null);
	};

	// The Gantt, and a row with an open sidebar, are as wide as the cover; reading stays narrower.
	const wide = shownTab === "timeplan" || sidebarInlineOpen === true;
	const rowClassName = cn(
		"px-page pt-2 pb-24 sm:pt-4 md:pt-5",
		wide ? "max-w-6xl" : shownTab === "notes" ? "max-w-5xl" : "max-w-3xl",
	);

	const planning = (
		<ProjectPlanningTab
			activeTask={activeTask}
			dateLocale={dateLocale}
			editable={editable}
			onAddTaskToPhase={addTask}
			onDragEnd={handleDragEnd}
			onDragStart={handleDragStart}
			onPhaseCreate={handlePhaseCreate}
			addedPhaseId={addedPhaseId}
			onPhaseAdd={() => void addPhase()}
			onPhaseDelete={setPhaseToDelete}
			onPhaseTitleUpdate={handlePhaseTitleUpdate}
			onPhaseUpdate={handlePhaseUpdate}
			onTaskAdd={() => addTask(null)}
			onTaskDelete={deleteTask}
			onTaskEdit={(task) => setOpenTaskId(task.id)}
			onTaskStatusChange={(taskId, status) => updateTaskMutation.mutate({ patch: { status }, taskId })}
			project={project}
			sensors={sensors}
			showTasks={showTasks}
			taskStatusDefinitions={taskStatusDefinitions}
			tasksEditable={tasksEditable}
		/>
	);

	return (
		<Tabs
			className="flex h-full flex-col overflow-hidden"
			onValueChange={setActiveTab}
			value={shownTab}
			{...showsRecord("project", project.id)}
		>
			<ProjectDetailHeader
				{...(editable
					? {
							onClientChange: updateProjectMutation.mutate,
							onConfigureClick: () => setOpenTabsConfig(true),
							onCoverChange: (cover) => updateProjectMutation.mutate({ cover }),
							onCoverUpload: uploadCoverMutation.mutateAsync,
							onSubtitleChange: (subtitle) => updateProjectMutation.mutate({ subtitle }),
						}
					: {})}
				openTaskCount={openTaskCount}
				project={project}
				team={hasPeople ? { catalog: people, editable } : null}
				visibleTabs={visibleTabs}
				wide={wide}
			/>
			<div className="min-h-0 flex-1 overflow-y-auto">
				{shownTab === "planning" ? (
					<DocSidebarLayout
						className={rowClassName}
						inlineMinWidth={1100}
						resizable
						sidebar={
							<ProjectSettingsPanel
								followsPhases={project.phases.some(({ start_date, end_date }) => start_date || end_date)}
								{...(editable ? { onSave: updateProjectMutation.mutate } : {})}
								project={project}
								team={
									hasPeople ? (
										<ProjectTeamMembersSection
											catalog={people}
											defaultExpanded
											editable={editable}
											projectId={id}
											projectTeamMembers={project.project_team}
											variant="sidebar"
										/>
									) : null
								}
							/>
						}
						sidebarLabel={t("detail.projectSettings.title")}
						storageKey={PROJECT_SETTINGS_SIDEBAR_KEY}
					>
						{planning}
					</DocSidebarLayout>
				) : shownTab === "notes" ? (
					<ProjectNotesTab className={rowClassName} editable={editable} projectId={id} />
				) : (
					<div className={cn("w-full", rowClassName)}>
						<div className="mt-4">
							<ProjectTimeplanSection
								dateLocale={dateLocale}
								endDate={project.end_date}
								{...(editable
									? {
											onPhaseCreate: handlePhaseCreate,
											onPhaseAdd: () => void addPhase(),
											onPhaseTitleUpdate: handlePhaseTitleUpdate,
											onPhaseUpdate: handlePhaseUpdate,
										}
									: {})}
								phases={project.phases}
								startDate={project.start_date}
							/>
						</div>
					</div>
				)}
			</div>

			<ProjectTabsConfigDialog
				availableTabs={allTabs}
				enabledTabs={enabledTabs}
				onClose={() => setOpenTabsConfig(false)}
				onTabsChange={(tabs) => updateProjectMutation.mutate({ enabled_tabs: tabs })}
				open={openTabsConfig}
			/>
			<PhaseDeleteDialog
				onClose={() => setPhaseToDelete(null)}
				onConfirm={async (choice) => {
					if (phaseToDelete) await handlePhaseDelete(phaseToDelete.id, choice);
				}}
				open={phaseToDelete !== null}
				phaseTitle={phaseToDelete?.title ?? ""}
				targetPhases={project.phases.filter((phase) => phase.id !== phaseToDelete?.id)}
				taskCount={project.phases.find((phase) => phase.id === phaseToDelete?.id)?.tasks.length ?? 0}
			/>
			<NewTaskDialog
				defaultPhaseId={addTaskPhaseId}
				onOpenChange={setNewTaskOpen}
				onSubmit={async (input) => {
					await createTaskMutation.mutateAsync({ ...input, project_id: id });
				}}
				open={newTaskOpen}
				project={newTaskProject}
				taskStatusDefinitions={taskStatusDefinitions}
				teamMembersCatalog={people}
			/>
			<TaskPanel
				onClose={() => setOpenTaskId(null)}
				{...(tasksEditable ? { onDelete: deleteTask } : {})}
				projectName={project.title}
				statuses={taskStatusDefinitions}
				taskId={openTaskId}
			/>
		</Tabs>
	);
}
