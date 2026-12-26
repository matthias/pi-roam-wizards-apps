import type { DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { useCallback, useState } from "react";
import type { PhaseTask, ProjectWithPhasesAndTasks } from "../api.ts";
import type { PhaseDeleteConfirm } from "../components/phase-delete-dialog.tsx";
import {
	useDeleteProjectPhaseMutation,
	useReorderProjectTasksMutation,
	useUpdateProjectTaskMutation,
} from "../optimistic-mutations.ts";

/** Dragging the project's tasks, and taking a phase out. */
export function useProjectDetailHandlers({
	id,
	project,
}: {
	id: string;
	project: ProjectWithPhasesAndTasks | null | undefined;
}) {
	const [activeTask, setActiveTask] = useState<PhaseTask | null>(null);
	const updateTaskMutation = useUpdateProjectTaskMutation(id);
	const reorderTasksMutation = useReorderProjectTasksMutation(id);
	const deletePhaseMutation = useDeleteProjectPhaseMutation(id);

	const handleDragStart = useCallback(
		(event: DragStartEvent) => {
			const activeId = event.active.id as string;
			let task = project?.general_tasks.find((t) => t.id === activeId);
			if (!task) {
				for (const phase of project?.phases || []) {
					task = phase.tasks.find((t) => t.id === activeId);
					if (task) {
						break;
					}
				}
			}
			setActiveTask(task || null);
		},
		[project],
	);

	const handleDragEnd = useCallback(
		(event: DragEndEvent) => {
			setActiveTask(null);
			const { active, over } = event;
			if (!(over && project)) {
				return;
			}

			const activeId = active.id as string;
			const overId = over.id as string;

			let sourceTask: PhaseTask | undefined;
			let sourcePhaseId: string | null = null;

			sourceTask = project.general_tasks.find((t) => t.id === activeId);
			if (!sourceTask) {
				for (const phase of project.phases) {
					const task = phase.tasks.find((t) => t.id === activeId);
					if (task) {
						sourceTask = task;
						sourcePhaseId = phase.id;
						break;
					}
				}
			}

			if (!sourceTask) {
				return;
			}

			let targetPhaseId: string | null = null;
			if (overId.startsWith("phase-")) {
				targetPhaseId = overId.replace("phase-", "");
			} else if (overId === "general-tasks") {
				targetPhaseId = null;
			} else {
				const targetTask = project.general_tasks.find((t) => t.id === overId);
				if (targetTask) {
					targetPhaseId = null;
				} else {
					for (const phase of project.phases) {
						if (phase.tasks.find((t) => t.id === overId)) {
							targetPhaseId = phase.id;
							break;
						}
					}
				}
			}

			if (targetPhaseId === sourcePhaseId) {
				const taskList = targetPhaseId
					? project.phases.find((p) => p.id === targetPhaseId)?.tasks || []
					: project.general_tasks;
				const oldIndex = taskList.findIndex((t) => t.id === activeId);
				const newIndex = taskList.findIndex((t) => t.id === overId);

				// Dropping on the phase container itself has no position to move to.
				if (newIndex >= 0 && oldIndex !== newIndex) {
					const previousIds = taskList.map((t) => t.id);
					reorderTasksMutation.mutate({
						orderedIds: arrayMove(previousIds, oldIndex, newIndex),
						phaseId: targetPhaseId,
					});
				}
			} else {
				const targetList = targetPhaseId
					? project.phases.find((p) => p.id === targetPhaseId)?.tasks || []
					: project.general_tasks;
				updateTaskMutation.mutate({
					patch: {
						order_index: targetList.length,
						phase_id: targetPhaseId,
					},
					taskId: activeId,
				});
			}
		},
		[project, reorderTasksMutation, updateTaskMutation],
	);

	const handlePhaseDelete = async (phaseId: string, { taskAction, targetPhaseId }: PhaseDeleteConfirm) => {
		const tasks = project?.phases.find(({ id }) => id === phaseId)?.tasks ?? [];
		await deletePhaseMutation.mutateAsync({
			phaseId,
			taskAction: taskAction === "move" ? { kind: "move", targetPhaseId } : { kind: "delete" },
			taskIds: tasks.map((task) => task.id),
		});
	};

	return {
		activeTask,
		handleDragEnd,
		handleDragStart,
		handlePhaseDelete,
	};
}
