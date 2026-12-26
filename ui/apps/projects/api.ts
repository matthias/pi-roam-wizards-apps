// Projects as the pages read and write them; their tasks are the tasks app's.

import type { Plain, PlainRow } from "../../../kit/define.ts";
import type { Query } from "../../../kit/shapes.ts";
import { projectsApp } from "../../../plugins/projects/app.ts";
import { allOf, differing, reach, recordsOf, rowOf, settable, writable } from "../../platform/records.ts";
import { deleteTasks, getProjectTasks, updateTasks } from "../tasks/api.ts";
import type { Task, TaskStatusDefinition } from "../tasks/src/schema/types.ts";

export type { TaskStatusDefinition };

export interface ProjectListItem {
	/** Its project in Pi is archived, private or gone. */
	archived: boolean;
	client_id: string | null;
	client_name: string | null;
	created_at: string;
	end_date: string | null;
	id: string;
	/** Its place in Pi; none: it has no project there yet. */
	pi_place: string | null;
	start_date: string | null;
	subtitle: string | null;
	/** Without it a project has no phases and dates. */
	timeplan_enabled: boolean;
	title: string;
	updated_at: string;
}

export interface ProjectPhase {
	created_at: string;
	end_date: string | null;
	id: string;
	is_main: boolean;
	order_index: number;
	project_id: string;
	start_date: string | null;
	title: string;
	updated_at: string;
}
export type ProjectPhasePatch = Partial<Pick<ProjectPhase, "end_date" | "is_main" | "start_date" | "title">>;
export type ProjectPhaseCreateInput = ProjectPhasePatch & { title: string };

export type PhaseTask = Task;

export type ProjectWithPhasesAndTasks = ProjectListItem & {
	phases: (ProjectPhase & { tasks: PhaseTask[] })[];
	general_tasks: PhaseTask[];
};

export type ProjectUpdateInput = Partial<
	Pick<
		ProjectListItem,
		"client_id" | "client_name" | "end_date" | "start_date" | "subtitle" | "timeplan_enabled" | "title"
	>
>;

export interface ProjectsQueryParams {
	client_id?: string;
	page?: number;
	pageSize?: number;
	search?: string;
	sortBy?: "title" | "start_date" | "end_date" | "created_at";
	sortOrder?: "asc" | "desc";
}

export interface ProjectsPaginatedResponse {
	data: ProjectListItem[];
	page: number;
	pageSize: number;
	total: number;
}

export type ProjectTaskCountsByStatus = Record<string, number | undefined>;

const projectsOf = (rows: readonly PlainRow[]): ProjectListItem[] =>
	rows.map(({ client_id_title, ...rest }) => ({
		...(rest as unknown as ProjectListItem),
		client_name: (client_id_title as string | undefined) ?? null,
	}));

const stored = (input: ProjectUpdateInput): Record<string, Plain> =>
	settable(projectsApp.entities.project!, { ...input });

const partsOf = (entity: string, project: string, signal?: AbortSignal) =>
	allOf({ entity: `projects.${entity}`, filter: [{ field: "project_id", is: "equal", value: project }] }, signal);

/** The tasks of a project; none where the tasks app is not in this place. */
const tasksOf = async (project: string, signal?: AbortSignal) =>
	recordsOf("tasks") === undefined ? [] : await getProjectTasks(project, signal);

export async function getProjects(
	params: ProjectsQueryParams = {},
	signal?: AbortSignal,
): Promise<ProjectsPaginatedResponse> {
	const { page = 1, pageSize = 25, sortBy = "title", sortOrder = "asc" } = params;
	const filter: NonNullable<Query["filter"]>[number][] = [{ field: "archived", is: "not", value: true }];
	if (params.client_id) filter.push({ field: "client_id", is: "equal", value: params.client_id });
	const { from, name } = reach("projects.project");
	const found = await from.find(
		{
			entity: name,
			filter,
			...(params.search ? { search: params.search } : {}),
			sort: { field: sortBy, down: sortOrder === "desc" },
			limit: pageSize,
			offset: (page - 1) * pageSize,
		},
		signal,
	);
	return { data: projectsOf(found.rows as PlainRow[]), page, pageSize, total: found.total };
}

export async function getProject(id: string, signal?: AbortSignal): Promise<ProjectWithPhasesAndTasks | null> {
	const [rows, phases, tasks] = await Promise.all([
		allOf({ entity: "projects.project", filter: [{ field: "id", is: "equal", value: id }] }, signal),
		partsOf("phase", id, signal),
		tasksOf(id, signal),
	]);
	const project = projectsOf(rows)[0];
	if (project === undefined) return null;
	const known = new Set(phases.map((phase) => phase.id));
	return {
		...project,
		phases: phases.map((phase) => ({
			...(phase as unknown as ProjectPhase),
			tasks: tasks.filter(({ phase_id }) => phase_id === phase.id),
		})),
		general_tasks: tasks.filter(({ phase_id }) => phase_id === null || !known.has(phase_id)),
	};
}

/** The record of the project of Pi in `place`; `null` while there is none. */
export async function projectIn(place: string, signal?: AbortSignal): Promise<string | null> {
	const rows = await allOf(
		{ entity: "projects.project", filter: [{ field: "pi_place", is: "equal", value: place }] },
		signal,
	);
	return rows[0]?.id ?? null;
}

const LISTED_WITHIN = 20_000;

/** Goes on with `id` as the project just made in `place`, once that is listed here. */
export async function joinPiProject(id: string, place: string): Promise<void> {
	for (const end = Date.now() + LISTED_WITHIN; ; ) {
		const pi_project = await projectIn(place);
		if (pi_project !== null) {
			await writable("projects").act("join_pi_project", id, { pi_project });
			return;
		}
		if (Date.now() > end) throw new Error("The new project is not listed here.");
		await new Promise((done) => setTimeout(done, 250));
	}
}

export async function updateProject(id: string, input: ProjectUpdateInput): Promise<void> {
	const set = differing(await rowOf("projects.project", id), stored(input));
	if (Object.keys(set).length > 0) await writable("projects").change([{ entity: "project", id, set }]);
}

/** Its tasks go with it, or stay without a project. */
export async function deleteProject(id: string, { deleteTasks: withTasks }: { deleteTasks: boolean }): Promise<void> {
	const tasks = await tasksOf(id);
	await writable("projects").change([{ entity: "project", id, remove: true }]);
	if (withTasks) await deleteTasks(tasks.map((task) => task.id));
}

export async function createPhase(project: string, input: ProjectPhaseCreateInput): Promise<ProjectPhase> {
	const { ids } = await writable("projects").change([{ entity: "phase", set: { project_id: project, ...input } }]);
	return (await rowOf("projects.phase", ids[0]!)) as unknown as ProjectPhase;
}

export async function updatePhase(id: string, patch: ProjectPhasePatch): Promise<void> {
	const set = differing(await rowOf("projects.phase", id), patch as Record<string, Plain>);
	if (Object.keys(set).length > 0) await writable("projects").change([{ entity: "phase", id, set }]);
}

export async function deletePhase(id: string): Promise<void> {
	await writable("projects").change([{ entity: "phase", id, remove: true }]);
}

/** How many tasks of a project have which status. */
export async function getTaskCounts(project: string, signal?: AbortSignal): Promise<ProjectTaskCountsByStatus> {
	const counts: Record<string, number> = {};
	for (const { status } of await tasksOf(project, signal)) counts[status] = (counts[status] ?? 0) + 1;
	return counts;
}
