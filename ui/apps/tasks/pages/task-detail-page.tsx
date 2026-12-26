import { MoreVertical, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Band } from "../../../platform/band.tsx";
import { isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { showsField, showsRecord, useShownRecord } from "../../../platform/point.ts";
import { useNavigate, useParams } from "../../../platform/router.tsx";
import { topbarIconButtonClassName } from "../../../ui-core/components/layout/shell/topbar-action-label.tsx";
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
import { Card } from "../../../ui-core/components/ui/card.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../../../ui-core/components/ui/dropdown-menu.tsx";
import { Textarea } from "../../../ui-core/components/ui/textarea.tsx";
import { useDeleteTaskMutation } from "../complex-optimistic-mutations.ts";
import { DocumentTitleInput } from "../components/document-title-input.tsx";
import { TaskCommentsActivityTabs } from "../components/task-comments-activity-tabs.tsx";
import { TaskEffortLine } from "../components/task-effort-line.tsx";
import { TaskLocationLine } from "../components/task-location-line.tsx";
import { TaskPeopleLine } from "../components/task-people-line.tsx";
import { TaskPlanningLine } from "../components/task-planning-line.tsx";
import { TaskStatusMenu } from "../components/task-status-menu.tsx";
import { useTaskWords, wordsOf } from "../hooks/use-task-words.ts";
import { useTasksRootCrumb } from "../hooks/use-tasks-root-crumb.ts";
import { tasksPaths } from "../lib/tasks-routes.ts";
import { buildAssigneeProfileMap, useTeamMembersCatalogQuery } from "../people.ts";
import type { TaskUpdateInput } from "../src/schema/types.ts";
import { BUILTIN_TASK_STATUS_DEFINITIONS } from "../task-status-builtins.ts";
import {
	useAddTaskCommentMutation,
	useTaskActivityQuery,
	useTaskDetailQuery,
	useTaskSettingsQuery,
	useUpdateTaskMutation,
} from "../tasks-queries.ts";

export function TaskDetailPage() {
	const { t } = useTranslation("tasks");
	const navigate = useNavigate();
	const { id = "" } = useParams<{ id: string }>();
	const [deleteOpen, setDeleteOpen] = useState(false);

	const detailQuery = useTaskDetailQuery(id);
	const activityQuery = useTaskActivityQuery(id);
	const settingsQuery = useTaskSettingsQuery();
	const peopleQuery = useTeamMembersCatalogQuery();
	const updateMutation = useUpdateTaskMutation(id);
	const commentMutation = useAddTaskCommentMutation(id);
	const deleteMutation = useDeleteTaskMutation();
	const assigneeProfiles = useMemo(() => buildAssigneeProfileMap(peopleQuery.data ?? []), [peopleQuery.data]);
	const statuses = settingsQuery.data?.task_status_definitions ?? BUILTIN_TASK_STATUS_DEFINITIONS;

	const task = detailQuery.data;
	useShownRecord("task", task?.id);
	const words = useTaskWords(task, updateMutation.mutateAsync);
	const readOnly = !isEditable("tasks");
	const save = (patch: TaskUpdateInput) => updateMutation.mutate(patch);

	const rootCrumb = useTasksRootCrumb();
	const title = task?.title ?? "…";
	usePageConfig({
		breadcrumbs: useMemo(() => [rootCrumb, { label: title }], [rootCrumb, title]),
		more:
			task && !readOnly ? (
				<DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setDeleteOpen(true)}>
					<Trash2 className="mr-2 h-4 w-4" />
					{t("delete.action")}
				</DropdownMenuItem>
			) : null,
	});

	if (detailQuery.isError)
		return <p className="p-page text-destructive text-sm">{detailQuery.error.message || t("detail.loadFailed")}</p>;
	if (task === undefined) return <p className="p-page text-muted-foreground text-sm">…</p>;

	const text = words.draft ?? wordsOf(task);
	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-hidden" {...showsRecord("task", task.id)}>
			<section className="min-h-0 flex-1 overflow-y-auto">
				<Band>
					<div className="max-w-4xl space-y-4 px-page pt-1 pb-4">
						<div className="space-y-2">
							<div className="flex flex-wrap items-center gap-2">
								<p className="flex min-w-0 flex-wrap items-center gap-2 font-mono text-muted-foreground text-sm">
									{task.identifier}
									<span {...showsField("status")}>
										<TaskStatusMenu
											definitions={statuses}
											onChange={readOnly ? undefined : (status) => save({ status })}
											status={task.status}
										/>
									</span>
								</p>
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
						</div>

						<div {...showsField("assignee_id")}>
							<TaskPeopleLine
								assigneeProfiles={assigneeProfiles}
								catalog={peopleQuery.data ?? []}
								disabled={readOnly}
								loading={peopleQuery.isLoading}
								onChange={save}
								value={task}
							/>
						</div>
					</div>
				</Band>
				<main className="min-w-0 max-w-4xl space-y-4 p-page pb-10">
					<Card variant="form" {...showsField("description")}>
						<Textarea
							className="-mx-[9px] min-h-[120px] w-[calc(100%+18px)] resize-y px-2 py-1"
							disabled={readOnly}
							onChange={(event) => {
								const description = event.target.value;
								words.change((now) => ({ ...now, description }));
							}}
							placeholder={t("detail.descriptionPlaceholder")}
							rows={6}
							value={text.description}
						/>
					</Card>

					<TaskPlanningLine
						disabled={readOnly}
						onDueDateChange={(due_date) => save({ due_date })}
						onPriorityChange={(priority) => save({ priority })}
						task={task}
					>
						<TaskEffortLine disabled={readOnly} onChange={save} task={task} />
					</TaskPlanningLine>

					<TaskCommentsActivityTabs
						activity={activityQuery.data ?? []}
						assigneeProfiles={assigneeProfiles}
						key={task.id}
						{...(readOnly ? {} : { onAddComment: commentMutation.mutateAsync })}
						posting={commentMutation.isPending}
						statusDefinitions={statuses}
						task={task}
					/>
				</main>
			</section>

			<AlertDialog onOpenChange={setDeleteOpen} open={deleteOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{t("delete.confirmTitle")}</AlertDialogTitle>
						<AlertDialogDescription>
							{t("delete.confirmDescription", { title: task.title })}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={deleteMutation.isPending}>{t("edit.cancel")}</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
							disabled={deleteMutation.isPending}
							onClick={() => deleteMutation.mutate(task.id, { onSuccess: () => navigate(tasksPaths.list) })}
						>
							{t("delete.action")}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
