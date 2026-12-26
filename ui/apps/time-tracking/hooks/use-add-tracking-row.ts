import { format, startOfWeek } from "date-fns";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import {
	addTrackingRow,
	getAllTasksCatalog,
	getPhasesCatalog,
	getProjectGeneralTasksCatalog,
	getTasksCatalog,
	joinTask,
	type Option,
	type ProjectOption,
} from "../api.ts";
import { optimisticId, useOptimisticTimeTracking } from "./use-optimistic-time-tracking.ts";

export type TrackingTargetMode = "task" | "project" | "custom";

export function useAddTrackingRow(
	currentWeek: Date,
	selectedUser: string,
	allProjects: ProjectOption[],
	projectsAvailable: boolean,
	tasksAvailable: boolean,
) {
	const { t } = useTranslation("time-tracking");
	const defaultMode = useMemo((): TrackingTargetMode => {
		if (tasksAvailable) {
			return "task";
		}
		if (projectsAvailable) {
			return "project";
		}
		return "custom";
	}, [projectsAvailable, tasksAvailable]);

	const [trackingMode, setTrackingMode] = useState<TrackingTargetMode>(defaultMode);
	const [addRowOpen, setAddRowOpen] = useState(false);
	const [selectedProject, setSelectedProject] = useState("");
	const [availablePhases, setAvailablePhases] = useState<Option[]>([]);
	const [selectedPhase, setSelectedPhase] = useState("");
	const [availableTasks, setAvailableTasks] = useState<Option[]>([]);
	const [allTasks, setAllTasks] = useState<Option[]>([]);
	const [selectedTask, setSelectedTask] = useState("");
	const [selectedDiscipline, setSelectedDiscipline] = useState("");
	const [manualProjectTitle, setManualProjectTitle] = useState("");
	const [manualPhaseTitle, setManualPhaseTitle] = useState("");
	const [manualTaskTitle, setManualTaskTitle] = useState("");
	const [addError, setAddError] = useState<string | null>(null);

	const weekStart = startOfWeek(currentWeek, { weekStartsOn: 1 });
	const weekStartStr = format(weekStart, "yyyy-MM-dd");
	const userId = selectedUser;
	const optimistic = useOptimisticTimeTracking(userId, weekStartStr);

	useEffect(() => {
		setTrackingMode(defaultMode);
	}, [defaultMode]);

	useEffect(() => {
		if (!(projectsAvailable && trackingMode === "project")) {
			return;
		}
		if (selectedProject) {
			getPhasesCatalog(selectedProject)
				.then(setAvailablePhases)
				.catch(() => setAvailablePhases([]));
			setSelectedPhase("");
			setSelectedTask("");
		}
	}, [selectedProject, projectsAvailable, trackingMode]);

	useEffect(() => {
		if (!(projectsAvailable && trackingMode === "project")) {
			return;
		}
		if (selectedPhase && selectedPhase !== "general") {
			getTasksCatalog(selectedPhase)
				.then(setAvailableTasks)
				.catch(() => setAvailableTasks([]));
			setSelectedTask("");
		} else if (selectedPhase === "general" && selectedProject) {
			getProjectGeneralTasksCatalog(selectedProject)
				.then(setAvailableTasks)
				.catch(() => setAvailableTasks([]));
			setSelectedTask("");
		} else {
			setAvailableTasks([]);
			setSelectedTask("");
		}
	}, [selectedPhase, selectedProject, projectsAvailable, trackingMode]);

	useEffect(() => {
		if (!(tasksAvailable && trackingMode === "task")) {
			setAllTasks([]);
			return;
		}
		getAllTasksCatalog()
			.then(setAllTasks)
			.catch(() => setAllTasks([]));
		setSelectedTask("");
	}, [tasksAvailable, trackingMode]);

	const reset = () => {
		setTrackingMode(defaultMode);
		setSelectedProject("");
		setSelectedPhase("");
		setSelectedTask("");
		setSelectedDiscipline("");
		setAvailablePhases([]);
		setAvailableTasks([]);
		setAllTasks([]);
		setManualProjectTitle("");
		setManualPhaseTitle("");
		setManualTaskTitle("");
		setAddError(null);
	};

	const handleAddRow = async () => {
		if (trackingMode === "task") {
			if (!selectedTask) {
				setAddError(t("errors.task"));
				return false;
			}
		} else if (trackingMode === "project") {
			if (!selectedProject) {
				setAddError(t("errors.project"));
				return false;
			}
		} else if (!(manualProjectTitle.trim() || manualTaskTitle.trim())) {
			setAddError(t("errors.title"));
			return false;
		}

		setAddError(null);
		try {
			const input = {
				user_id: userId,
				date: weekStartStr,
				discipline: selectedDiscipline || null,
				project_id: trackingMode === "project" ? selectedProject || null : null,
				phase_id: trackingMode === "project" && selectedPhase && selectedPhase !== "general" ? selectedPhase : null,
				task_id:
					trackingMode === "task"
						? selectedTask || null
						: trackingMode === "project"
							? selectedTask || null
							: null,
				manual_project_title: trackingMode === "custom" ? manualProjectTitle.trim() || null : null,
				manual_phase_title: trackingMode === "custom" ? manualPhaseTitle.trim() || null : null,
				manual_task_title: trackingMode === "custom" ? manualTaskTitle.trim() || null : null,
			};
			const project = allProjects.find((item) => item.id === selectedProject);
			const task =
				trackingMode === "task"
					? allTasks.find((item) => item.id === selectedTask)
					: availableTasks.find((item) => item.id === selectedTask);
			const phase = availablePhases.find((item) => item.id === selectedPhase);
			const temporaryId = optimisticId();
			await optimistic.addRow(
				{
					client_name: project?.client_name ?? "",
					discipline: selectedDiscipline || undefined,
					id: temporaryId,
					manual_phase_title: input.manual_phase_title,
					manual_project_title: input.manual_project_title,
					manual_task_title: input.manual_task_title,
					phase_id: input.phase_id,
					phase_title: phase?.title ?? input.manual_phase_title ?? undefined,
					planned_hours: 0,
					project_id: input.project_id,
					project_title: project?.title ?? input.manual_project_title ?? task?.title ?? "–",
					task_id: input.task_id,
					task_title: task?.title ?? input.manual_task_title ?? undefined,
					type:
						input.task_id || input.manual_task_title
							? "task"
							: input.phase_id || input.manual_phase_title
								? "phase"
								: "project",
				},
				() => addTrackingRow(input),
			);

			if (input.task_id) {
				void joinTask(input.task_id, userId).catch(() => {});
			}

			setAddRowOpen(false);
			reset();
			return true;
		} catch (error) {
			const message = error instanceof Error ? error.message : t("calendar.saveFailed");
			setAddError(message);
			return false;
		}
	};

	return {
		addRowOpen,
		setAddRowOpen,
		trackingMode,
		setTrackingMode,
		selectedProject,
		setSelectedProject,
		availablePhases,
		selectedPhase,
		setSelectedPhase,
		availableTasks,
		allTasks,
		selectedTask,
		setSelectedTask,
		selectedDiscipline,
		setSelectedDiscipline,
		manualProjectTitle,
		setManualProjectTitle,
		manualPhaseTitle,
		setManualPhaseTitle,
		manualTaskTitle,
		setManualTaskTitle,
		addError,
		allProjects,
		handleAddRow,
		projectsAvailable,
		tasksAvailable,
	};
}
