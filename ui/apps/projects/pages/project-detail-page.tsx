import { PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import { isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { usePiProjects } from "../../../platform/pi-projects.ts";
import { showsRecord, useShownRecord } from "../../../platform/point.ts";
import { recordsOf } from "../../../platform/records.ts";
import { useParams } from "../../../platform/router.tsx";
import { DocSidebarLayout, DocSidebarToggle } from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar.tsx";
import { useDocSidebar } from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar-store.ts";
import { cn } from "../../../ui-core/utils.ts";
import { useCreateTaskMutation } from "../../tasks/complex-optimistic-mutations.ts";
import { NewTaskDialog } from "../../tasks/components/new-task-dialog.tsx";
import { useCreateAndGive } from "../../tasks/hand-over.ts";
import { type TeamMemberCatalogRow, useTeamMembersCatalogQuery } from "../../tasks/people.ts";
import { BUILTIN_TASK_STATUS_DEFINITIONS } from "../../tasks/task-status-builtins.ts";
import { useTaskSettingsQuery } from "../../tasks/tasks-queries.ts";
import type { ProjectPhase } from "../api.ts";
import { PhaseDeleteDialog } from "../components/phase-delete-dialog.tsx";
import { ProjectDetailHeader } from "../components/project-detail-header.tsx";
import { ProjectDetailSkeleton } from "../components/project-detail-skeleton.tsx";
import { ProjectPlanningTab } from "../components/project-planning-tab.tsx";
import { ProjectSettingsPanel } from "../components/project-settings-panel.tsx";
import { TaskPanel } from "../components/task-panel.tsx";
import { useProjectDetailHandlers } from "../hooks/use-project-detail-handlers.ts";
import { useProjectsRootCrumb } from "../hooks/use-projects-root-crumb.ts";
import { PROJECT_SETTINGS_SIDEBAR_KEY } from "../lib/project-settings-sidebar.ts";
import {
	useCreateProjectPhaseMutation,
	useDeleteProjectTaskMutation,
	useJoinPiProjectMutation,
	useUpdateProjectDetailMutation,
	useUpdateProjectPhaseMutation,
	useUpdateProjectTaskMutation,
} from "../optimistic-mutations.ts";
import { useProjectIn, useProjectQuery } from "../queries.ts";

const NOBODY: TeamMemberCatalogRow[] = [];

/** The overview of the project of Pi in `place`, shown by that project. */
export function ProjectInPiPage() {
	const { place = "" } = useParams<{ place: string }>();
	const { data: id } = useProjectIn(place);
	return id ? <ProjectOverview id={id} /> : <ProjectDetailSkeleton />;
}

export function ProjectDetailPage() {
	const { id = "" } = useParams<{ id: string }>();
	return <ProjectOverview id={id} />;
}

function ProjectOverview({ id }: { readonly id: string }) {
	const { t, i18n } = useTranslation("projects");
	const editable = isEditable("projects");
	const showTasks = recordsOf("tasks") !== undefined;
	const tasksEditable = isEditable("tasks");

	const [phaseToDelete, setPhaseToDelete] = useState<ProjectPhase | null>(null);
	const [addedPhaseId, setAddedPhaseId] = useState<string | null>(null);
	const [openTaskId, setOpenTaskId] = useState<string | null>(null);
	const [addTaskPhaseId, setAddTaskPhaseId] = useState<string | null>(null);
	const [newTaskOpen, setNewTaskOpen] = useState(false);
	const settingsSidebar = useDocSidebar(PROJECT_SETTINGS_SIDEBAR_KEY);

	const peopleQuery = useTeamMembersCatalogQuery();
	const people = peopleQuery.data ?? NOBODY;
	const taskStatusDefinitions =
		useTaskSettingsQuery().data?.task_status_definitions ?? BUILTIN_TASK_STATUS_DEFINITIONS;

	const projectQuery = useProjectQuery(id);
	const project = projectQuery.data;
	useShownRecord("project", project?.id);

	// A project of Pi is shown there, wherever it was opened from.
	const { inside, make, open } = usePiProjects();
	const elsewhere = inside === undefined && project?.pi_place && !project.archived ? project.pi_place : undefined;
	useEffect(() => {
		if (elsewhere) open(elsewhere, { replace: true });
	}, [elsewhere, open]);

	const createPhaseMutation = useCreateProjectPhaseMutation(id);
	const updatePhaseMutation = useUpdateProjectPhaseMutation(id);
	const updateProjectMutation = useUpdateProjectDetailMutation(id);
	const joinMutation = useJoinPiProjectMutation(id);
	const createTask = useCreateAndGive(useCreateTaskMutation().mutateAsync);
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

	const sidebarInlineOpen = settingsSidebar.mode === "inline" && settingsSidebar.open;

	const rootCrumb = useProjectsRootCrumb();
	usePageConfig({
		breadcrumbs: useMemo(() => [rootCrumb, { label: projectTitle ?? "…" }], [rootCrumb, projectTitle]),
		actions: useMemo(
			() => <DocSidebarToggle label={t("detail.projectSettings.title")} storageKey={PROJECT_SETTINGS_SIDEBAR_KEY} />,
			[t],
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
	if (project === undefined || elsewhere) {
		return <ProjectDetailSkeleton />;
	}
	if (project === null) {
		return <p className="p-page text-muted-foreground text-sm">{t("detail.notFound")}</p>;
	}

	const dateLocale = i18n.language.startsWith("de") ? "de" : "en";
	const addPhase = async () => setAddedPhaseId(await handlePhaseCreate(t("detail.timeline.newPhase")));
	const addTask = (phaseId: string | null) => {
		setAddTaskPhaseId(phaseId);
		setNewTaskOpen(true);
	};
	const deleteTask = (taskId: string) => {
		deleteTaskMutation.mutate(taskId);
		setOpenTaskId(null);
	};

	const wide = sidebarInlineOpen;
	const rowClassName = cn("px-page pt-2 pb-24 sm:pt-4 md:pt-5", wide ? "max-w-6xl" : "max-w-3xl");
	const makeInPi =
		editable && make && !joinMutation.isPending
			? () =>
					make(
						(place) => joinMutation.mutate(place, { onSuccess: () => open(place, { replace: true }) }),
						project.title.slice(0, 200),
					)
			: undefined;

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
		<div className="flex h-full flex-col overflow-hidden" {...showsRecord("project", project.id)}>
			<ProjectDetailHeader
				{...(editable
					? {
							onClientChange: updateProjectMutation.mutate,
							onSubtitleChange: (subtitle) => updateProjectMutation.mutate({ subtitle }),
						}
					: {})}
				{...(makeInPi ? { onMakeInPi: makeInPi } : {})}
				project={project}
				wide={wide}
			/>
			<div className="min-h-0 flex-1 overflow-y-auto">
				<DocSidebarLayout
					className={rowClassName}
					inlineMinWidth={1100}
					resizable
					sidebar={
						<ProjectSettingsPanel
							followsPhases={project.phases.some(({ start_date, end_date }) => start_date || end_date)}
							{...(editable ? { onSave: updateProjectMutation.mutate } : {})}
							project={project}
						/>
					}
					sidebarLabel={t("detail.projectSettings.title")}
					storageKey={PROJECT_SETTINGS_SIDEBAR_KEY}
				>
					{planning}
				</DocSidebarLayout>
			</div>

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
					await createTask({ ...input, project_id: id });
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
		</div>
	);
}
