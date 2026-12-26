import type { Option, ProjectOption, TrackingRow } from "../api.ts";

interface BuildCalendarTargetRowInput {
	allProjects: ProjectOption[];
	allTasks: Option[];
	fallbackProjectLabel: string;
	fallbackTaskLabel: string;
	kind: "row" | "task" | "project" | "custom";
	manualPhase: string;
	manualProject: string;
	manualTask: string;
	phaseId: string;
	phases: Option[];
	projectId: string;
	projectTaskId: string;
	projectTasks: Option[];
	selectedRow: TrackingRow | undefined;
	taskId: string;
}

export function buildCalendarTargetRow({
	allProjects,
	allTasks,
	fallbackProjectLabel,
	fallbackTaskLabel,
	kind,
	manualPhase,
	manualProject,
	manualTask,
	phaseId,
	phases,
	projectId,
	projectTaskId,
	projectTasks,
	selectedRow,
	taskId,
}: BuildCalendarTargetRowInput): TrackingRow | null {
	if (kind === "row") {
		return selectedRow ?? null;
	}
	if (kind === "task" && taskId) {
		const taskTitle = allTasks.find((task) => task.id === taskId)?.title;
		return {
			client_name: "",
			id: "dialog-target",
			planned_hours: 0,
			project_title: taskTitle ?? fallbackTaskLabel,
			task_id: taskId,
			task_title: taskTitle,
			type: "task",
		};
	}
	if (kind === "project" && projectId) {
		return {
			client_name: allProjects.find((project) => project.id === projectId)?.client_name ?? "",
			id: "dialog-target",
			phase_id: phaseId && phaseId !== "general" ? phaseId : null,
			phase_title: phases.find((phase) => phase.id === phaseId)?.title,
			planned_hours: 0,
			project_id: projectId,
			project_title: allProjects.find((project) => project.id === projectId)?.title ?? fallbackProjectLabel,
			task_id: projectTaskId || null,
			task_title: projectTasks.find((task) => task.id === projectTaskId)?.title,
			type: projectTaskId ? "task" : phaseId ? "phase" : "project",
		};
	}
	if (kind !== "custom") {
		return null;
	}
	const project = manualProject.trim();
	const phase = manualPhase.trim();
	const task = manualTask.trim();
	return {
		client_name: "",
		id: "dialog-target",
		phase_title: phase || undefined,
		planned_hours: 0,
		manual_phase_title: phase || null,
		manual_project_title: project || null,
		manual_task_title: task || null,
		project_title: project || task || "–",
		task_title: task || undefined,
		type: task ? "task" : phase ? "phase" : "project",
	};
}
