import type { Task, TaskCreateInput, TasksQueryParams } from "../src/schema/types.ts";

/** A new task as the list shows it until it is saved. */
export function optimisticTask(input: TaskCreateInput, id: string): Task {
	const now = new Date().toISOString();
	return {
		collaborator_user_ids: [],
		completed_at: null,
		created_at: now,
		description: null,
		discipline: null,
		due_date: null,
		hours: null,
		id,
		identifier: "",
		order_index: 0,
		phase_id: null,
		primary_assignee_agent_type_key: null,
		primary_assignee_kind: "none",
		primary_assignee_user_id: null,
		priority: "medium",
		project_id: null,
		status: "todo",
		updated_at: now,
		...input,
	};
}

export function taskMatchesList(task: Task, params: TasksQueryParams): boolean {
	return (
		(!params.status || task.status === params.status) &&
		(!params.priority || task.priority === params.priority) &&
		(!params.project_id || task.project_id === params.project_id) &&
		(!params.assigned_to || task.primary_assignee_user_id === params.assigned_to) &&
		(!params.assignee_kind || task.primary_assignee_kind === params.assignee_kind) &&
		(!params.search || task.title.toLowerCase().includes(params.search.toLowerCase()))
	);
}
