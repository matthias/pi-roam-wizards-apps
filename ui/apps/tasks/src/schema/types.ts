import type { TaskStatusColor } from "./task-status-colors.ts";

export type { TaskStatusColor } from "./task-status-colors.ts";

export type TaskStatus = string;
export type TaskPriority = "critical" | "high" | "medium" | "low";
export type PrimaryAssigneeKind = "user" | "agent" | "none";

export interface TaskStatusDefinition {
	color: TaskStatusColor;
	id: string;
	label: string;
	locked?: boolean;
}

export interface TaskSettings {
	identifier_prefix: string;
	task_status_definitions: TaskStatusDefinition[];
}
export type TaskSettingsUpdateInput = Partial<TaskSettings>;

export interface Task {
	collaborator_user_ids: string[];
	completed_at: string | null;
	created_at: string;
	description: string | null;
	discipline: string | null;
	due_date: string | null;
	hours: number | null;
	id: string;
	identifier: string;
	order_index: number;
	phase_id: string | null;
	/** `AGENT` for a task the agent does. */
	primary_assignee_agent_type_key: string | null;
	primary_assignee_kind: PrimaryAssigneeKind;
	/** A contact of the organization. */
	primary_assignee_user_id: string | null;
	priority: TaskPriority;
	project_id: string | null;
	status: TaskStatus;
	title: string;
	updated_at: string;
}

export interface TaskComment {
	author: string;
	author_kind: "person" | "agent";
	content: string;
	created_at: string;
	id: string;
}

export type TaskActivityEvent = "made" | "status" | "assignee" | "comment" | "changed";

export interface TaskActivity {
	actor: string;
	actor_kind: "person" | "agent";
	/** The comment's words. */
	content?: string;
	created_at: string;
	event: TaskActivityEvent;
	/** The names of the fields it changed. */
	fields: string[];
	from: string | null;
	id: string;
	to: string | null;
}

export interface TaskDetail extends Task {
	comments: TaskComment[];
}

export interface TasksQueryParams {
	assigned_to?: string;
	assignee_kind?: PrimaryAssigneeKind;
	page?: number;
	pageSize?: number;
	priority?: string;
	project_id?: string;
	search?: string;
	sortBy?: "updated_at" | "created_at" | "title" | "status" | "identifier";
	sortOrder?: "asc" | "desc";
	status?: string;
}

export interface TasksPaginatedResponse {
	data: Task[];
	page: number;
	pageSize: number;
	total: number;
}

export type TaskUpdateInput = Partial<Omit<Task, "completed_at" | "created_at" | "id" | "identifier" | "updated_at">>;
export type TaskCreateInput = TaskUpdateInput & { title: string };
