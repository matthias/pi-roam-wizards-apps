// Projects as the pages read and write them; their tasks are the tasks app's.

import type { Plain, PlainRow } from "../../../kit/define.ts";
import type { Query, Wanted } from "../../../kit/shapes.ts";
import { type Cover, coverOf } from "../../../logic/projects.ts";
import { projectsApp } from "../../../plugins/projects/app.ts";
import { allOf, differing, reach, recordsOf, rowOf, settable, writable } from "../../platform/records.ts";
import { deleteTasks, getProjectTasks, updateTasks } from "../tasks/api.ts";
import type { Task, TaskStatusDefinition } from "../tasks/src/schema/types.ts";

export type { TaskStatusDefinition };

export type ProjectMemberRole = "project-lead" | "project-member" | "project-external";

export interface ProjectTeamMemberRow {
	full_name: string;
	project_id: string;
	role: ProjectMemberRole;
	role_name: string | null;
	/** The contact the member is. */
	user_id: string;
}

export interface ProjectListItem {
	client_id: string | null;
	client_name: string | null;
	cover: Cover | null;
	created_at: string;
	/** The tabs shown, in their order; none: the usual ones. */
	enabled_tabs: string[] | null;
	end_date: string | null;
	id: string;
	lead_id: string | null;
	project_team: ProjectTeamMemberRow[];
	start_date: string | null;
	subtitle: string | null;
	/** Without it a project has no phases and dates. */
	timeplan_enabled: boolean;
	title: string;
	updated_at: string;
}

export interface ProjectNote {
	content: string | null;
	created_at: string;
	id: string;
	order_index: number;
	project_id: string;
	title: string | null;
	updated_at: string;
}
export type ProjectNoteInput = { content?: string | null; title?: string | null };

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
		| "client_id"
		| "client_name"
		| "cover"
		| "enabled_tabs"
		| "end_date"
		| "start_date"
		| "subtitle"
		| "timeplan_enabled"
		| "title"
	>
>;
export type ProjectCreateInput = ProjectUpdateInput & { title: string };
export type ProjectTeamMemberUpdate = Pick<ProjectTeamMemberRow, "role" | "role_name" | "user_id">;

export interface ProjectsQueryParams {
	client_id?: string;
	lead_id?: string;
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

const projectsOf = (rows: readonly PlainRow[], members: readonly PlainRow[]): ProjectListItem[] =>
	rows.map(({ cover, enabled_tabs, client_id_title, ...rest }) => ({
		...(rest as unknown as ProjectListItem),
		client_name: (client_id_title as string | undefined) ?? null,
		cover: coverOf(cover),
		enabled_tabs: enabled_tabs ? String(enabled_tabs).split(",") : null,
		project_team: members
			.filter(({ project_id }) => project_id === rest.id)
			.map(({ project_id, contact_id, contact_id_title, role, role_name }) => ({
				full_name: String(contact_id_title ?? ""),
				project_id: String(project_id),
				role: `project-${role}` as ProjectMemberRole,
				role_name: role_name as string | null,
				user_id: String(contact_id),
			})),
	}));

function stored(input: ProjectUpdateInput): Record<string, Plain> {
	const { cover, enabled_tabs, ...rest } = input;
	return {
		...settable(projectsApp.entities.project!, rest),
		...(cover === undefined ? {} : { cover: cover === null ? null : JSON.stringify(cover) }),
		...(enabled_tabs === undefined ? {} : { enabled_tabs: enabled_tabs?.join(",") || null }),
	};
}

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
	const filter: NonNullable<Query["filter"]>[number][] = [];
	if (params.client_id) filter.push({ field: "client_id", is: "equal", value: params.client_id });
	if (params.lead_id) filter.push({ field: "lead_id", is: "equal", value: params.lead_id });
	const { from, name } = reach("projects.project");
	const [found, members] = await Promise.all([
		from.find(
			{
				entity: name,
				filter,
				...(params.search ? { search: params.search } : {}),
				sort: { field: sortBy, down: sortOrder === "desc" },
				limit: pageSize,
				offset: (page - 1) * pageSize,
			},
			signal,
		),
		allOf({ entity: "projects.member" }, signal),
	]);
	return { data: projectsOf(found.rows as PlainRow[], members), page, pageSize, total: found.total };
}

export async function getProject(id: string, signal?: AbortSignal): Promise<ProjectWithPhasesAndTasks | null> {
	const [rows, members, phases, tasks] = await Promise.all([
		allOf({ entity: "projects.project", filter: [{ field: "id", is: "equal", value: id }] }, signal),
		partsOf("member", id, signal),
		partsOf("phase", id, signal),
		tasksOf(id, signal),
	]);
	const project = projectsOf(rows, members)[0];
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

export async function createProject(input: ProjectCreateInput): Promise<{ id: string }> {
	const { ids } = await writable("projects").change([{ entity: "project", set: stored(input) }]);
	return { id: ids[0]! };
}

export async function updateProject(id: string, input: ProjectUpdateInput): Promise<void> {
	const set = differing(await rowOf("projects.project", id), stored(input));
	if (Object.keys(set).length > 0) await writable("projects").change([{ entity: "project", id, set }]);
}

/** Makes the team what `next` says, changing only the members that differ. */
export async function setProjectTeam(project: string, next: readonly ProjectTeamMemberUpdate[]): Promise<void> {
	const now = await partsOf("member", project);
	const changes: Wanted[] = now
		.filter(({ contact_id }) => !next.some(({ user_id }) => user_id === contact_id))
		.map(({ id }) => ({ entity: "member", id, remove: true }));
	for (const { user_id, role, role_name } of next) {
		const set = { role: role.replace("project-", ""), role_name };
		const row = now.find(({ contact_id }) => contact_id === user_id);
		if (row === undefined)
			changes.push({ entity: "member", set: { project_id: project, contact_id: user_id, ...set } });
		else {
			const differs = differing(row, set);
			if (Object.keys(differs).length > 0) changes.push({ entity: "member", id: row.id, set: differs });
		}
	}
	if (changes.length > 0) await writable("projects").change(changes);
}

/** Its tasks go with it, or stay without a project. */
export async function deleteProject(id: string, { deleteTasks: withTasks }: { deleteTasks: boolean }): Promise<void> {
	const tasks = await tasksOf(id);
	await writable("projects").change([{ entity: "project", id, remove: true }]);
	if (withTasks) await deleteTasks(tasks.map((task) => task.id));
}

export async function getProjectNotes(project: string, signal?: AbortSignal): Promise<ProjectNote[]> {
	return (await partsOf("note", project, signal)) as unknown as ProjectNote[];
}

export async function getProjectNote(id: string): Promise<ProjectNote> {
	return (await rowOf("projects.note", id)) as unknown as ProjectNote;
}

export async function createProjectNote(project: string, id: string, input: ProjectNoteInput): Promise<ProjectNote> {
	await writable("projects").change([{ entity: "note", as: id, set: { project_id: project, ...input } }]);
	return await getProjectNote(id);
}

export async function updateProjectNote(id: string, input: ProjectNoteInput): Promise<void> {
	await writable("projects").change([{ entity: "note", id, set: { ...input } }]);
}

export async function deleteProjectNote(id: string): Promise<void> {
	await writable("projects").change([{ entity: "note", id, remove: true }]);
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

const PICTURE_WIDTH = 1_800;
/** A record holds a picture of at most a million characters. */
const PICTURE_MAX = 950_000;

/** Keeps a picture, no larger than the cover needs it, and makes it the project's cover. */
export async function uploadProjectCover(project: string, file: File): Promise<void> {
	const picture = await createImageBitmap(file);
	const canvas = document.createElement("canvas");
	let scale = Math.min(1, PICTURE_WIDTH / picture.width);
	let data = "";
	do {
		canvas.width = Math.max(1, Math.round(picture.width * scale));
		canvas.height = Math.max(1, Math.round(picture.height * scale));
		canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
		data = canvas.toDataURL("image/jpeg", 0.82);
		scale *= 0.75;
	} while (data.length > PICTURE_MAX);
	const id = crypto.randomUUID();
	await writable("projects").change([
		{ entity: "cover_image", as: id, set: { project_id: project, name: file.name.slice(0, 200), data } },
		{ entity: "project", id: project, set: stored({ cover: { type: "image", value: id } }) },
	]);
}

export async function getCoverPicture(id: string, signal?: AbortSignal): Promise<string> {
	return String((await rowOf("projects.cover_image", id, signal)).data);
}
