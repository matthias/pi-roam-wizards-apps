import { toast } from "sonner";
import {
	createOptimisticId,
	patchOptimisticItems,
	prependOptimisticItem,
	reconcileOptimisticItem,
	removeOptimisticItems,
	useMutation,
	useQueryClient,
} from "../../platform/query.ts";
import { createTask, deleteTasks, updateTask, updateTasks } from "./api.ts";
import { optimisticTask, taskMatchesList } from "./lib/task-list-optimistic-cache.ts";
import type {
	Task,
	TaskCreateInput,
	TasksPaginatedResponse,
	TasksQueryParams,
	TaskUpdateInput,
} from "./src/schema/types.ts";
import { taskKeys } from "./tasks-queries.ts";

function updateTaskLists(
	queryClient: ReturnType<typeof useQueryClient>,
	update: (
		current: TasksPaginatedResponse | undefined,
		params: TasksQueryParams,
	) => TasksPaginatedResponse | undefined,
) {
	for (const [key, current] of queryClient.getQueriesData<TasksPaginatedResponse>({
		queryKey: [...taskKeys.all, "list"],
	})) {
		queryClient.setQueryData(key, update(current, key.at(-1) as TasksQueryParams));
	}
}

export function useCreateTaskMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: TaskCreateInput) => createTask(input),
		onMutate: async (input) => {
			const optimisticId = createOptimisticId();
			const optimistic = optimisticTask(input, optimisticId);
			await queryClient.cancelQueries({ queryKey: taskKeys.all });
			updateTaskLists(queryClient, (current, params) =>
				taskMatchesList(optimistic, params) ? prependOptimisticItem(current, optimistic) : current,
			);
			return { optimisticId };
		},
		onError: (error, _input, context) => {
			if (context) {
				updateTaskLists(queryClient, (current) => removeOptimisticItems(current, new Set([context.optimisticId])));
			}
			void queryClient.invalidateQueries({ queryKey: taskKeys.all });
			toast.error(error.message);
		},
		onSuccess: (saved, _input, context) => {
			if (context) {
				updateTaskLists(queryClient, (current) => reconcileOptimisticItem(current, context.optimisticId, saved));
			}
			void queryClient.invalidateQueries({ queryKey: taskKeys.detail(saved.id) });
		},
	});
}

export function useUpdateTasksListMutation(_params: TasksQueryParams) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ taskId, input }: { taskId: string; input: TaskUpdateInput }) => updateTask(taskId, input),
		onMutate: async ({ taskId, input }) => {
			await queryClient.cancelQueries({ queryKey: taskKeys.all });
			updateTaskLists(queryClient, (current, params) =>
				patchOptimisticItems<Task>(current, new Set([taskId]), input, (task) => taskMatchesList(task, params)),
			);
		},
		onError: (error) => {
			void queryClient.invalidateQueries({ queryKey: taskKeys.all });
			toast.error(error.message);
		},
		onSuccess: (saved) => {
			updateTaskLists(queryClient, (current, params) =>
				taskMatchesList(saved, params)
					? patchOptimisticItems<Task>(current, new Set([saved.id]), saved)
					: removeOptimisticItems(current, new Set([saved.id])),
			);
			void queryClient.invalidateQueries({ queryKey: taskKeys.detail(saved.id) });
		},
	});
}

export function useDeleteTaskMutation() {
	return useDeleteTasksMutation((id: string) => [id]);
}

export function useBulkDeleteTasksMutation() {
	return useDeleteTasksMutation((ids: string[]) => ids);
}

function useDeleteTasksMutation<T>(toIds: (input: T) => string[]) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (input: T) => {
			await deleteTasks(toIds(input));
		},
		onMutate: async (input) => {
			const ids = new Set(toIds(input));
			await queryClient.cancelQueries({ queryKey: taskKeys.all });
			updateTaskLists(queryClient, (current) => removeOptimisticItems(current, ids));
			for (const id of ids) {
				queryClient.removeQueries({ queryKey: taskKeys.detail(id) });
			}
		},
		onError: (error) => {
			void queryClient.invalidateQueries({ queryKey: taskKeys.all });
			toast.error(error.message);
		},
	});
}

export function useBulkUpdateTasksMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async ({ taskIds, input }: { taskIds: string[]; input: TaskUpdateInput }) =>
			await updateTasks(taskIds.map((id) => ({ id, input }))),
		onMutate: async ({ taskIds, input }) => {
			const ids = new Set(taskIds);
			await queryClient.cancelQueries({ queryKey: taskKeys.all });
			updateTaskLists(queryClient, (current, params) =>
				patchOptimisticItems<Task>(current, ids, input, (task) => taskMatchesList(task, params)),
			);
		},
		onError: (error) => {
			void queryClient.invalidateQueries({ queryKey: taskKeys.all });
			toast.error(error.message);
		},
	});
}
