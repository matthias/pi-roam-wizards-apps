import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { useNavigate } from "../../../platform/router.tsx";
import { useCreateTaskMutation } from "../complex-optimistic-mutations.ts";
import { NewTaskDialog } from "../components/new-task-dialog.tsx";
import { TasksTopbarActions } from "../components/tasks-topbar-actions.tsx";
import { useCreateAndGive } from "../hand-over.ts";
import { tasksPaths } from "../lib/tasks-routes.ts";
import { useTeamMembersCatalogQuery } from "../people.ts";
import type { TaskCreateInput } from "../src/schema/types.ts";
import { BUILTIN_TASK_STATUS_DEFINITIONS } from "../task-status-builtins.ts";
import { useTaskSettingsQuery } from "../tasks-queries.ts";

export function useTasksTopbarActions() {
	const { t } = useTranslation("tasks");
	const navigate = useNavigate();

	const [createTaskOpen, setCreateTaskOpen] = useState(false);
	const [createAgentTypeKey, setCreateAgentTypeKey] = useState<string | null>(null);

	const settingsQuery = useTaskSettingsQuery();
	const teamMembersCatalogQuery = useTeamMembersCatalogQuery();
	const createTaskMutation = useCreateTaskMutation();
	const create = useCreateAndGive(createTaskMutation.mutateAsync);

	const taskStatusDefinitions = settingsQuery.data?.task_status_definitions ?? BUILTIN_TASK_STATUS_DEFINITIONS;

	const openCreateTask = useCallback((agentTypeKey?: string | null) => {
		setCreateAgentTypeKey(agentTypeKey?.trim() || null);
		setCreateTaskOpen(true);
	}, []);

	const handleCreateTaskOpenChange = useCallback((open: boolean) => {
		setCreateTaskOpen(open);
		if (!open) {
			setCreateAgentTypeKey(null);
		}
	}, []);

	const handleCreateTaskSubmit = useCallback(
		async (data: TaskCreateInput) => {
			const created = await create(data);
			setCreateTaskOpen(false);
			setCreateAgentTypeKey(null);
			navigate(tasksPaths.taskDetail(created.id));
		},
		[create, navigate],
	);

	const pageActions = useMemo(
		() => <TasksTopbarActions newTaskLabel={t("list.newTask")} onCreateTask={() => openCreateTask()} />,
		[openCreateTask, t],
	);

	const topbarDialogs = (
		<NewTaskDialog
			defaultAgentTypeKey={createAgentTypeKey}
			onOpenChange={handleCreateTaskOpenChange}
			onSubmit={handleCreateTaskSubmit}
			open={createTaskOpen}
			taskStatusDefinitions={taskStatusDefinitions}
			teamMembersCatalog={teamMembersCatalogQuery.data ?? []}
		/>
	);

	return {
		openCreateTask,
		pageActions,
		topbarDialogs,
	};
}
