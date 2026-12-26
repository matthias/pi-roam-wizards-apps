import type {
	PhaseTask,
	ProjectPhase,
	ProjectPhaseCreateInput,
	ProjectPhasePatch,
	ProjectUpdateInput,
	ProjectWithPhasesAndTasks,
} from "../api.ts";

// The phases of a project and its own fields as its page holds them. Each function gives the same object back when
// nothing changed.

export type ProjectDetailPhase = ProjectWithPhasesAndTasks["phases"][number];

function byOrderIndex(left: ProjectPhase, right: ProjectPhase): number {
	return left.order_index - right.order_index;
}

/** The project's dates follow its phases, as the app settles them once a phase has a date. */
function withSyncedDates(project: ProjectWithPhasesAndTasks): ProjectWithPhasesAndTasks {
	let start: string | null = null;
	let end: string | null = null;
	for (const phase of project.phases) {
		for (const date of [phase.start_date, phase.end_date]) {
			if (!date) {
				continue;
			}
			if (!start || date < start) {
				start = date;
			}
			if (!end || date > end) {
				end = date;
			}
		}
	}
	return start === null || (start === project.start_date && end === project.end_date)
		? project
		: { ...project, end_date: end, start_date: start };
}

export function optimisticPhase(
	input: ProjectPhaseCreateInput,
	projectId: string,
	id: string,
	now = new Date().toISOString(),
): ProjectDetailPhase {
	return {
		created_at: now,
		end_date: input.end_date ?? null,
		id,
		is_main: input.is_main ?? false,
		order_index: Number.MAX_SAFE_INTEGER,
		project_id: projectId,
		start_date: input.start_date ?? null,
		tasks: [],
		title: input.title,
		updated_at: now,
	};
}

export function insertPhase(
	project: ProjectWithPhasesAndTasks | undefined,
	phase: ProjectDetailPhase,
): ProjectWithPhasesAndTasks | undefined {
	if (!project) {
		return project;
	}
	return withSyncedDates({
		...project,
		phases: [...project.phases, phase].sort(byOrderIndex),
	});
}

export function patchPhase(
	project: ProjectWithPhasesAndTasks | undefined,
	phaseId: string,
	patch: ProjectPhasePatch,
): ProjectWithPhasesAndTasks | undefined {
	if (!project) {
		return project;
	}
	if (!project.phases.some((phase) => phase.id === phaseId)) {
		return project;
	}
	return withSyncedDates({
		...project,
		// A saved phase carries no tasks, so the cached ones are kept.
		phases: project.phases
			.map((phase) => (phase.id === phaseId ? { ...phase, ...patch, tasks: phase.tasks } : phase))
			.sort(byOrderIndex),
	});
}

/**
 * Remove a phase and settle its tasks the way the caller settles them on the
 * server: `move` reparents them to another bucket, `delete` drops them.
 */
export function removePhase(
	project: ProjectWithPhasesAndTasks | undefined,
	phaseId: string,
	taskAction: { kind: "delete" } | { kind: "move"; targetPhaseId: string | null },
): ProjectWithPhasesAndTasks | undefined {
	if (!project) {
		return project;
	}
	const removed = project.phases.find((phase) => phase.id === phaseId);
	if (!removed) {
		return project;
	}

	const phases = project.phases.filter((phase) => phase.id !== phaseId);
	if (taskAction.kind === "delete") {
		return withSyncedDates({ ...project, phases });
	}

	const moved: PhaseTask[] = removed.tasks.map((task) => ({
		...task,
		phase_id: taskAction.targetPhaseId,
	}));
	if (taskAction.targetPhaseId === null) {
		return withSyncedDates({
			...project,
			general_tasks: [...project.general_tasks, ...moved],
			phases,
		});
	}
	return withSyncedDates({
		...project,
		phases: phases.map((phase) =>
			phase.id === taskAction.targetPhaseId ? { ...phase, tasks: [...phase.tasks, ...moved] } : phase,
		),
	});
}

export function reconcilePhase(
	project: ProjectWithPhasesAndTasks | undefined,
	optimisticId: string,
	saved: ProjectPhase,
): ProjectWithPhasesAndTasks | undefined {
	if (!project) {
		return project;
	}
	const temporary = project.phases.find((phase) => phase.id === optimisticId);
	if (!temporary) {
		return project.phases.some((phase) => phase.id === saved.id)
			? project
			: insertPhase(project, { ...saved, tasks: [] });
	}
	return withSyncedDates({
		...project,
		phases: project.phases
			.filter((phase) => phase.id !== saved.id)
			.map((phase) => (phase.id === optimisticId ? { ...saved, tasks: temporary.tasks } : phase))
			.sort(byOrderIndex),
	});
}

export const patchProject = (
	project: ProjectWithPhasesAndTasks | undefined,
	patch: ProjectUpdateInput,
): ProjectWithPhasesAndTasks | undefined => project && { ...project, ...patch };
