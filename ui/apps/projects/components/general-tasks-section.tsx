import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { useTranslation } from "../../../platform/i18n.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import type { PhaseTask, TaskStatusDefinition } from "../api.ts";
import { TASK_LIST_CARD_CLASS, TaskCard } from "./task-card.tsx";

interface GeneralTasksSectionProps {
	onAddTask?: () => void;
	onTaskDelete?: (taskId: string) => void;
	onTaskEdit?: (task: PhaseTask) => void;
	onTaskStatusChange?: (taskId: string, status: string) => void;
	taskStatusDefinitions: TaskStatusDefinition[];
	tasks: PhaseTask[];
}

export function GeneralTasksSection({
	tasks,
	onAddTask,
	onTaskStatusChange,
	onTaskEdit,
	onTaskDelete,
	taskStatusDefinitions,
}: GeneralTasksSectionProps) {
	const { t } = useTranslation("projects");
	const { setNodeRef } = useDroppable({ id: "general-tasks" });
	const addTaskButton = onAddTask ? (
		<Button
			className="h-auto justify-start px-3 py-1.5 pl-8 text-muted-foreground"
			onClick={onAddTask}
			size="sm"
			type="button"
			variant="ghost"
		>
			<Plus className="mr-1 h-4 w-4" />
			{t("detail.addTask")}
		</Button>
	) : null;

	return (
		<div className="mt-6 space-y-3">
			<h3 className="font-heading font-semibold text-lg">{t("detail.generalTasks")}</h3>
			<div className="min-h-[50px]" ref={setNodeRef}>
				{tasks.length === 0 ? (
					<div className="space-y-2">
						<p className="text-muted-foreground text-sm">{t("detail.noGeneralTasks")}</p>
						{addTaskButton}
					</div>
				) : (
					<SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
						<div className="space-y-2">
							<div className={TASK_LIST_CARD_CLASS}>
								{tasks.map((task) => (
									<TaskCard
										key={task.id}
										onDelete={onTaskDelete}
										onEdit={onTaskEdit}
										onStatusChange={onTaskStatusChange}
										task={task}
										taskStatusDefinitions={taskStatusDefinitions}
									/>
								))}
							</div>
							{addTaskButton}
						</div>
					</SortableContext>
				)}
			</div>
		</div>
	);
}
