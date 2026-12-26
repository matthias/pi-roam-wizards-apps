import { toast } from "sonner";
import {
	beginOptimisticUpdate,
	keepPreviousData,
	useMutation,
	useQuery,
	useQueryClient,
} from "../../platform/query.ts";
import {
	addTaskComment,
	getTask,
	getTaskActivity,
	getTaskSettings,
	getTasks,
	updateTask,
	updateTaskSettings,
} from "./api.ts";
import type {
	TaskDetail,
	TaskSettings,
	TaskSettingsUpdateInput,
	TasksQueryParams,
	TaskUpdateInput,
} from "./src/schema/types.ts";

export const taskKeys = {
	all: ["tasks"] as const,
	list: (params: TasksQueryParams) => [...taskKeys.all, "list", params] as const,
	detail: (id: string) => [...taskKeys.all, "detail", id] as const,
	activity: (id: string) => [...taskKeys.all, "activity", id] as const,
	settings: () => [...taskKeys.all, "settings"] as const,
};

export function useTasksListQuery(params: TasksQueryParams) {
	return useQuery({
		queryKey: taskKeys.list(params),
		queryFn: ({ signal }) => getTasks(params, signal),
		placeholderData: keepPreviousData,
	});
}

export function useTaskDetailQuery(id: string) {
	return useQuery({ queryKey: taskKeys.detail(id), queryFn: ({ signal }) => getTask(id, signal), enabled: !!id });
}

export function useTaskActivityQuery(id: string) {
	return useQuery({
		queryKey: taskKeys.activity(id),
		queryFn: ({ signal }) => getTaskActivity(id, signal),
		enabled: !!id,
	});
}

export function useTaskSettingsQuery() {
	return useQuery({ queryKey: taskKeys.settings(), queryFn: ({ signal }) => getTaskSettings(signal) });
}

export function useUpdateTaskMutation(id: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: TaskUpdateInput) => updateTask(id, input),
		onMutate: async (input) => ({
			transaction: await beginOptimisticUpdate<TaskDetail>(queryClient, {
				queryKey: taskKeys.detail(id),
				update: (current) => (current ? { ...current, ...input } : current),
			}),
		}),
		onError: (error, _input, context) => {
			context?.transaction.rollback();
			toast.error(error.message);
		},
		onSuccess: (saved) => {
			queryClient.setQueryData<TaskDetail | undefined>(taskKeys.detail(id), (current) =>
				current ? { ...current, ...saved } : current,
			);
			void queryClient.invalidateQueries({ queryKey: taskKeys.activity(id) });
		},
	});
}

export function useAddTaskCommentMutation(id: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (content: string) => addTaskComment(id, content),
		onError: (error) => toast.error(error.message),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: taskKeys.detail(id) });
			void queryClient.invalidateQueries({ queryKey: taskKeys.activity(id) });
		},
	});
}
