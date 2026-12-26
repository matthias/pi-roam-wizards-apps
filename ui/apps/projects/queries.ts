import { keepPreviousData, useQuery } from "../../platform/query.ts";
import { getProject, getProjects, getTaskCounts, type ProjectsQueryParams, projectIn } from "./api.ts";
import { type ProjectTaskProgressSummary, summarizeProjectTaskCounts } from "./lib/project-task-progress.ts";

export const projectKeys = {
	all: ["projects"] as const,
	detail: (id: string) => [...projectKeys.all, "detail", id] as const,
	lists: () => [...projectKeys.all, "list"] as const,
	list: (params: ProjectsQueryParams) => [...projectKeys.lists(), params] as const,
	in: (place: string) => [...projectKeys.all, "in", place] as const,
	taskCounts: (project: string) => [...projectKeys.all, "task-counts", project] as const,
};

export function useProjectsList(params: ProjectsQueryParams) {
	return useQuery({
		queryKey: projectKeys.list(params),
		queryFn: ({ signal }) => getProjects(params, signal),
		placeholderData: keepPreviousData,
	});
}

/** `null` when there is no such project any more. */
export function useProjectQuery(id: string) {
	return useQuery({
		queryKey: projectKeys.detail(id),
		queryFn: ({ signal }) => getProject(id, signal),
		enabled: id !== "",
	});
}

export function useProjectTaskCounts(project: string | null) {
	return useQuery({
		queryKey: projectKeys.taskCounts(project ?? ""),
		queryFn: ({ signal }) => getTaskCounts(project!, signal),
		enabled: project !== null,
	});
}

export function useProjectsTaskProgress(projects: readonly string[], enabled: boolean) {
	const ids = [...projects].sort();
	return useQuery({
		queryKey: [...projectKeys.all, "task-progress", ids],
		queryFn: async ({ signal }) =>
			new Map<string, ProjectTaskProgressSummary>(
				await Promise.all(
					ids.map(async (id) => [id, summarizeProjectTaskCounts(await getTaskCounts(id, signal))] as const),
				),
			),
		enabled: enabled && ids.length > 0,
		placeholderData: keepPreviousData,
	});
}

/** A kept picture never changes: another one is another record. */
/** The record of the project of Pi in `place`; `null` until it is listed. */
export function useProjectIn(place: string) {
	return useQuery({ queryKey: projectKeys.in(place), queryFn: ({ signal }) => projectIn(place, signal) });
}
