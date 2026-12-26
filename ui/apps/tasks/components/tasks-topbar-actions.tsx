import { TASK_TABLE } from "../../../../logic/import-tasks.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { AddButton } from "../../../platform/import.tsx";

interface TasksTopbarActionsProps {
	newTaskLabel: string;
	onCreateTask: () => void;
}

export function TasksTopbarActions({ newTaskLabel, onCreateTask }: TasksTopbarActionsProps) {
	const { t } = useTranslation("tasks");
	return (
		<AddButton
			imports={{ app: "tasks", names: true, takes: TASK_TABLE, what: t("sidebar.tasks") }}
			label={newTaskLabel}
			onAdd={onCreateTask}
		/>
	);
}
