// What the pages change, shown at once and taken back when it is refused.

import { toast } from "sonner";
import {
	beginOptimisticUpdate,
	createOptimisticId,
	removeOptimisticItems,
	useMutation,
	useQueryClient,
} from "../../platform/query.ts";
import { deleteTasks, updateTask, updateTasks } from "../tasks/api.ts";
import type { TaskUpdateInput } from "../tasks/src/schema/types.ts";
import {
	createPhase,
	deletePhase,
	deleteProject,
	joinPiProject,
	type ProjectPhaseCreateInput,
	type ProjectPhasePatch,
	type ProjectsPaginatedResponse,
	type ProjectUpdateInput,
	type ProjectWithPhasesAndTasks,
	updatePhase,
	updateProject,
} from "./api.ts";
import {
	insertPhase,
	optimisticPhase,
	patchPhase,
	patchProject,
	reconcilePhase,
	removePhase,
} from "./lib/project-detail-phase-cache.ts";
import { patchTask, removeTask, reorderTasks } from "./lib/project-detail-task-cache.ts";
import { projectKeys } from "./queries.ts";

export function useDeleteProjectsMutation() {
	const client = useQueryClient();
	return useMutation({
		mutationFn: async ({ ids, deleteTasks }: { ids: readonly string[]; deleteTasks: boolean }) => {
			for (const id of ids) await deleteProject(id, { deleteTasks });
		},
		onMutate: async ({ ids }) => {
			await client.cancelQueries({ queryKey: projectKeys.lists() });
			client.setQueriesData<ProjectsPaginatedResponse>({ queryKey: projectKeys.lists() }, (now) =>
				removeOptimisticItems(now, new Set(ids)),
			);
		},
		onError: (error) => {
			client.invalidateQueries({ queryKey: projectKeys.all });
			toast.error(error.message);
		},
	});
}

/** A project from before goes on as the one just made in Pi. */
export const useJoinPiProjectMutation = (project: string) =>
	useMutation({
		mutationFn: (place: string) => joinPiProject(project, place),
		onError: (error) => toast.error(error.message),
	});

type Project = ProjectWithPhasesAndTasks | undefined;

/** A change of a project's page: `show` says how the page looks once it is saved. */
function useProjectChange<Input>(
	project: string,
	save: (input: Input) => Promise<unknown>,
	show: (now: Project, input: Input) => Project,
) {
	const client = useQueryClient();
	return useMutation({
		mutationFn: save,
		onMutate: (input) =>
			beginOptimisticUpdate<ProjectWithPhasesAndTasks>(client, {
				queryKey: projectKeys.detail(project),
				update: (now) => show(now, input),
			}),
		onError: (error, _input, change) => {
			change?.invalidate();
			toast.error(error.message);
		},
	});
}

export const useUpdateProjectTaskMutation = (project: string) =>
	useProjectChange(
		project,
		({ taskId, patch }: { taskId: string; patch: TaskUpdateInput }) => updateTask(taskId, patch),
		(now, { taskId, patch }) => patchTask(now, taskId, patch),
	);

export const useDeleteProjectTaskMutation = (project: string) =>
	useProjectChange(project, (id: string) => deleteTasks([id]), removeTask);

type Order = { readonly orderedIds: readonly string[]; readonly phaseId: string | null };
export const useReorderProjectTasksMutation = (project: string) =>
	useProjectChange(
		project,
		({ orderedIds }: Order) => updateTasks(orderedIds.map((id, at) => ({ id, input: { order_index: at } }))),
		(now, { orderedIds, phaseId }) => reorderTasks(now, phaseId, orderedIds),
	);

export const useUpdateProjectPhaseMutation = (project: string) =>
	useProjectChange(
		project,
		({ phaseId, patch }: { phaseId: string; patch: ProjectPhasePatch }) => updatePhase(phaseId, patch),
		(now, { phaseId, patch }) => patchPhase(now, phaseId, patch),
	);

type PhaseRemoval = {
	readonly phaseId: string;
	readonly taskIds: readonly string[];
	readonly taskAction: { kind: "delete" } | { kind: "move"; targetPhaseId: string | null };
};
/** Its tasks go to another phase, or with it. */
export const useDeleteProjectPhaseMutation = (project: string) =>
	useProjectChange(
		project,
		async ({ phaseId, taskIds, taskAction }: PhaseRemoval) => {
			await deletePhase(phaseId);
			if (taskAction.kind === "delete") await deleteTasks(taskIds);
			else if (taskAction.targetPhaseId !== null)
				await updateTasks(taskIds.map((id) => ({ id, input: { phase_id: taskAction.targetPhaseId } })));
		},
		(now, { phaseId, taskAction }) => removePhase(now, phaseId, taskAction),
	);

export const useUpdateProjectDetailMutation = (project: string) =>
	useProjectChange(project, (patch: ProjectUpdateInput) => updateProject(project, patch), patchProject);

export function useCreateProjectPhaseMutation(project: string) {
	const client = useQueryClient();
	const queryKey = projectKeys.detail(project);
	return useMutation({
		mutationFn: (input: ProjectPhaseCreateInput) => createPhase(project, input),
		onMutate: async (input) => {
			const id = createOptimisticId();
			const change = await beginOptimisticUpdate<ProjectWithPhasesAndTasks>(client, {
				queryKey,
				update: (now) => insertPhase(now, optimisticPhase(input, project, id)),
			});
			return { id, change };
		},
		onError: (error, _input, made) => {
			made?.change.invalidate();
			toast.error(error.message);
		},
		onSuccess: (saved, _input, { id }) => {
			client.setQueryData<ProjectWithPhasesAndTasks>(queryKey, (now) => reconcilePhase(now, id, saved));
		},
	});
}
