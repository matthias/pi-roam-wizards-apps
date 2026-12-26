import { useMemo } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { showsField, showsRecord, useShownRecord } from "../../../platform/point.ts";
import { useNavigate } from "../../../platform/router.tsx";
import { SidePanel, SidePanelContent } from "../../../ui-core/components/ui/side-panel.tsx";
import { Textarea } from "../../../ui-core/components/ui/textarea.tsx";
import { DocumentTitleInput } from "../../tasks/components/document-title-input.tsx";
import { TaskCommentsActivityTabs } from "../../tasks/components/task-comments-activity-tabs.tsx";
import { TaskEffortLine } from "../../tasks/components/task-effort-line.tsx";
import { TaskLocationLine } from "../../tasks/components/task-location-line.tsx";
import { TaskPeopleLine } from "../../tasks/components/task-people-line.tsx";
import { TaskPlanningLine } from "../../tasks/components/task-planning-line.tsx";
import { TaskStatusMenu } from "../../tasks/components/task-status-menu.tsx";
import { useTaskWords, wordsOf } from "../../tasks/hooks/use-task-words.ts";
import { tasksPaths } from "../../tasks/lib/tasks-routes.ts";
import { buildAssigneeProfileMap, useTeamMembersCatalogQuery } from "../../tasks/people.ts";
import type { TaskDetail, TaskStatusDefinition, TaskUpdateInput } from "../../tasks/src/schema/types.ts";
import {
	useAddTaskCommentMutation,
	useTaskActivityQuery,
	useTaskDetailQuery,
	useUpdateTaskMutation,
} from "../../tasks/tasks-queries.ts";
import { useSidePanelWidth } from "../hooks/use-side-panel-width.ts";
import { ProjectPanelHeader } from "./side-panel-header.tsx";

interface TaskPanelProps {
	/** Absent: tasks are only read. */
	onDelete?: (id: string) => void;
	onClose: () => void;
	projectName: string;
	statuses: TaskStatusDefinition[];
	taskId: string | null;
}

/** A task beside its project: all of it, changed in place. */
export function TaskPanel({ onClose, onDelete, projectName, statuses, taskId }: TaskPanelProps) {
	const { t } = useTranslation("projects");
	const navigate = useNavigate();
	const { width, startResize } = useSidePanelWidth({
		storageKey: "projects.taskFormWidth",
		defaultWidth: 672,
		minWidth: 360,
	});
	const task = useTaskDetailQuery(taskId ?? "").data;

	return (
		<SidePanel
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			open={taskId !== null}
		>
			<SidePanelContent
				className="flex w-full flex-col gap-0 p-0 sm:max-w-none"
				showCloseButton={false}
				style={{ width: `${width}px`, maxWidth: "95vw" }}
			>
				<div
					aria-hidden
					className="absolute inset-y-0 left-0 z-50 w-1.5 cursor-col-resize transition-colors hover:bg-primary/40 active:bg-primary/60"
					onPointerDown={startResize}
				/>
				<ProjectPanelHeader
					onClose={onClose}
					{...(onDelete && taskId ? { onDelete: () => onDelete(taskId) } : {})}
					onExpand={() => navigate(tasksPaths.taskDetail(taskId!))}
					projectName={projectName}
					title={task?.title ?? t("detail.taskForm.editTask")}
				/>
				<div className="flex-1 overflow-y-auto">
					{task ? <TaskBody key={task.id} readOnly={!onDelete} statuses={statuses} task={task} /> : null}
				</div>
			</SidePanelContent>
		</SidePanel>
	);
}

function TaskBody({
	readOnly,
	statuses,
	task,
}: {
	readOnly: boolean;
	statuses: TaskStatusDefinition[];
	task: TaskDetail;
}) {
	const { t } = useTranslation("tasks");
	const activity = useTaskActivityQuery(task.id).data ?? [];
	const peopleQuery = useTeamMembersCatalogQuery();
	const updateMutation = useUpdateTaskMutation(task.id);
	const commentMutation = useAddTaskCommentMutation(task.id);
	const assigneeProfiles = useMemo(() => buildAssigneeProfileMap(peopleQuery.data ?? []), [peopleQuery.data]);
	const words = useTaskWords(task, updateMutation.mutateAsync);
	useShownRecord("tasks.task", task.id);
	const save = (patch: TaskUpdateInput) => updateMutation.mutate(patch);
	const text = words.draft ?? wordsOf(task);

	return (
		<div className="space-y-4 p-4" {...showsRecord("tasks.task", task.id)}>
			<div className="flex flex-wrap items-center gap-2 font-mono text-muted-foreground text-sm">
				{task.identifier}
				<TaskStatusMenu
					definitions={statuses}
					onChange={readOnly ? undefined : (status) => save({ status })}
					status={task.status}
				/>
				<TaskLocationLine disabled={readOnly} onChange={save} task={task} />
			</div>
			<div {...showsField("title")}>
				<DocumentTitleInput
					disabled={readOnly}
					onBlur={() => {
						if (text.title.trim() === "") words.change((now) => ({ ...now, title: task.title }));
					}}
					onChange={(title) => words.change((now) => ({ ...now, title }))}
					placeholder={t("form.title")}
					value={text.title}
				/>
			</div>
			<TaskPeopleLine
				assigneeProfiles={assigneeProfiles}
				catalog={peopleQuery.data ?? []}
				disabled={readOnly}
				loading={peopleQuery.isLoading}
				onChange={save}
				value={task}
			/>
			<TaskPlanningLine
				disabled={readOnly}
				onDueDateChange={(due_date) => save({ due_date })}
				onPriorityChange={(priority) => save({ priority })}
				task={task}
			>
				<TaskEffortLine disabled={readOnly} onChange={save} task={task} />
			</TaskPlanningLine>
			<div {...showsField("description")}>
				<Textarea
					className="min-h-[120px] resize-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
					disabled={readOnly}
					onChange={(event) => {
						const description = event.target.value;
						words.change((now) => ({ ...now, description }));
					}}
					placeholder={t("detail.descriptionPlaceholder")}
					value={text.description}
				/>
			</div>
			<TaskCommentsActivityTabs
				activity={activity}
				assigneeProfiles={assigneeProfiles}
				{...(readOnly ? {} : { onAddComment: commentMutation.mutateAsync })}
				posting={commentMutation.isPending}
				statusDefinitions={statuses}
				task={task}
			/>
		</div>
	);
}
