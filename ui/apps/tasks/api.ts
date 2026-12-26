// Tasks as the pages read and write them. Pages of other apps use this too: `recordsOf` says how they reach the tasks.

import type { Plain, PlainRow } from "../../../kit/define.ts";
import type { ChangeSet, Query, RecordPage } from "../../../kit/shapes.ts";
import { statusesOf } from "../../../logic/tasks.ts";
import { language } from "../../platform/i18n.ts";
import { allOf, differing, ONLY, reach, records, rowOf, writable } from "../../platform/records.ts";
import { AGENT } from "./lib/agent.ts";
import type {
	Task,
	TaskActivity,
	TaskComment,
	TaskCreateInput,
	TaskDetail,
	TaskSettings,
	TaskSettingsUpdateInput,
	TasksPaginatedResponse,
	TasksQueryParams,
	TaskUpdateInput,
} from "./src/schema/types.ts";

/** The name of an entity of the tasks on the page of the app shown. */
export const called = (entity: string) => (records().app === "tasks" ? entity : `tasks.${entity}`);

const KINDS = { none: "none", person: "user", agent: "agent" } as const;
const listOf = (text: unknown) => (text ? String(text).split(",").filter(Boolean) : []);

export function taskOf(row: PlainRow): Task {
	const { assignee_kind, assignee_id, collaborators, ...rest } = row as PlainRow & {
		assignee_kind: keyof typeof KINDS;
	};
	return {
		...(rest as unknown as Task),
		primary_assignee_kind: KINDS[assignee_kind],
		primary_assignee_user_id: assignee_id as string | null,
		primary_assignee_agent_type_key: assignee_kind === "agent" ? AGENT : null,
		collaborator_user_ids: listOf(collaborators),
		order_index: Number(row.order_index ?? 0),
	};
}

/** What a page wants set, by the names the records have. */
function stored(input: TaskUpdateInput): Record<string, Plain> {
	const {
		primary_assignee_kind: kind,
		primary_assignee_user_id: person,
		primary_assignee_agent_type_key: _,
		collaborator_user_ids: along,
		...rest
	} = input;
	const set: Record<string, Plain> = {};
	for (const [field, value] of Object.entries(rest)) if (value !== undefined) set[field] = value;
	if (kind !== undefined) {
		set.assignee_kind = kind === "user" ? "person" : kind;
		set.assignee_id = kind === "user" ? (person ?? null) : null;
	}
	if (along !== undefined) set.collaborators = along.join(",") || null;
	return set;
}

function queryOf(params: TasksQueryParams): Query {
	const filter: NonNullable<Query["filter"]>[number][] = [];
	const equal = (field: string, value: string | undefined) => {
		if (value) filter.push({ field, is: "equal", value });
	};
	equal("status", params.status);
	equal("priority", params.priority);
	equal("project_id", params.project_id);
	equal("assignee_id", params.assigned_to);
	if (params.assignee_kind) equal("assignee_kind", params.assignee_kind === "user" ? "person" : params.assignee_kind);
	return {
		entity: "task",
		filter,
		...(params.search ? { search: params.search } : {}),
		sort: { field: params.sortBy ?? "updated_at", down: (params.sortOrder ?? "desc") === "desc" },
	};
}

export async function getTasks(params: TasksQueryParams = {}, signal?: AbortSignal): Promise<TasksPaginatedResponse> {
	const { page = 1, pageSize = 25 } = params;
	const { from, name } = reach("tasks.task");
	const found = await from.find(
		{ ...queryOf(params), entity: name, limit: pageSize, offset: (page - 1) * pageSize },
		signal,
	);
	return { data: (found.rows as PlainRow[]).map(taskOf), page, pageSize, total: found.total };
}

/** All tasks of a project, in the order its phases show them. */
export async function getProjectTasks(project: string, signal?: AbortSignal): Promise<Task[]> {
	const rows = await allOf(
		{
			entity: "tasks.task",
			filter: [{ field: "project_id", is: "equal", value: project }],
			sort: { field: "order_index" },
		},
		signal,
	);
	return rows.map(taskOf);
}

export async function getTask(id: string, signal?: AbortSignal): Promise<TaskDetail> {
	const page = await pageOf(id, signal);
	const comments = page.children.find(({ entity }) => entity === "comment")?.rows ?? [];
	return { ...taskOf(page.row as PlainRow), comments: comments as unknown as TaskComment[] };
}

async function pageOf(id: string, signal?: AbortSignal): Promise<RecordPage> {
	const { from, name } = reach("tasks.task");
	const page = await from.record(name, id, signal);
	if (page === null) throw new Error(`There is no task "${id}" any more.`);
	return page;
}

export async function createTask(input: TaskCreateInput): Promise<Task> {
	const { ids } = await writable("tasks").change([{ entity: "task", set: stored(input) }]);
	return taskOf(await rowOf("tasks.task", ids[0]!));
}

export async function updateTask(id: string, input: TaskUpdateInput): Promise<Task> {
	const now = await rowOf("tasks.task", id);
	const set = differing(now, stored(input));
	if (Object.keys(set).length === 0) return taskOf(now);
	await writable("tasks").change([{ entity: "task", id, set }]);
	return taskOf(await rowOf("tasks.task", id));
}

export async function updateTasks(changes: readonly { readonly id: string; readonly input: TaskUpdateInput }[]) {
	if (changes.length > 0)
		await writable("tasks").change(changes.map(({ id, input }) => ({ entity: "task", id, set: stored(input) })));
}

export async function deleteTasks(ids: readonly string[]): Promise<void> {
	if (ids.length > 0) await writable("tasks").change(ids.map((id) => ({ entity: "task", id, remove: true })));
}

export async function addTaskComment(id: string, content: string): Promise<void> {
	await writable("tasks").change([{ entity: "comment", set: { task_id: id, content } }]);
}

export async function getTaskSettings(signal?: AbortSignal): Promise<TaskSettings> {
	const row = await rowOf("tasks.settings", ONLY, signal);
	return {
		identifier_prefix: String(row.identifier_prefix ?? ""),
		task_status_definitions: statusesOf(
			row.task_status_definitions,
			language(),
		) as TaskSettings["task_status_definitions"],
	};
}

export async function updateTaskSettings(input: TaskSettingsUpdateInput): Promise<TaskSettings> {
	const { task_status_definitions: statuses, ...rest } = input;
	await writable("tasks").change([
		{
			entity: "settings",
			id: ONLY,
			set: { ...rest, ...(statuses === undefined ? {} : { task_status_definitions: JSON.stringify(statuses) }) },
		},
	]);
	return getTaskSettings();
}

export async function getTaskActivity(id: string, signal?: AbortSignal): Promise<TaskActivity[]> {
	const page = await pageOf(id, signal);
	const comments = page.children.find(({ entity }) => entity === "comment")?.rows ?? [];
	const own = new Set([id, ...(comments as unknown as TaskComment[]).map((comment) => comment.id)]);
	return page.history.flatMap((set) => activityOf(set, own));
}

/** What one change set did to a task and its comments, one line each. */
function activityOf(set: ChangeSet, own: ReadonlySet<string>): TaskActivity[] {
	const lines: TaskActivity[] = [];
	for (const change of set.changes) {
		if (!own.has(change.id)) continue;
		const add = (event: TaskActivity["event"], more: Partial<TaskActivity> = {}) =>
			lines.push({
				id: `${set.id}:${change.id}:${event}`,
				actor: set.who,
				actor_kind: set.whoKind === "person" ? "person" : "agent",
				created_at: set.at,
				event,
				fields: [],
				from: null,
				to: null,
				...more,
			});
		if (change.entity === "tasks.comment") {
			if (change.kind === "made") add("comment", { content: change.title });
			continue;
		}
		if (change.kind === "made") {
			add("made");
			continue;
		}
		const { before = {}, after = {}, fields } = change;
		const text = (value: unknown) => (value == null ? null : String(value));
		if (fields.includes("status")) add("status", { from: text(before.status), to: text(after.status) });
		if (fields.includes("assignee_kind") || fields.includes("assignee_id"))
			add("assignee", { to: text(after.assignee_id) ?? (after.assignee_kind === "agent" ? AGENT : null) });
		const rest = fields.filter((field) => !["status", "assignee_kind", "assignee_id", "order_index"].includes(field));
		if (rest.length > 0) add("changed", { fields: rest });
	}
	return lines;
}
