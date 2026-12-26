// Where a task can belong: the projects app's projects and their phases, by title.

import { useQuery } from "../../platform/query.ts";
import { allOf } from "../../platform/records.ts";

export interface TitledItem {
	id: string;
	title: string;
}

/** Fails where the projects app is not installed: the pages then leave projects out. */
export function useProjectsMinimalQuery(enabled = true) {
	return useQuery({
		enabled,
		queryKey: ["projects", "list-minimal"],
		retry: false,
		queryFn: async ({ signal }): Promise<TitledItem[]> => {
			const rows = await allOf({ entity: "projects.project", sort: { field: "title" } }, signal);
			return rows.map(({ id, title }) => ({ id, title: String(title) }));
		},
	});
}

export function useProjectPhasesQuery(project: string | null) {
	return useQuery({
		enabled: project !== null,
		queryKey: ["projects", "phases", project],
		queryFn: async ({ signal }): Promise<TitledItem[]> => {
			const rows = await allOf(
				{ entity: "projects.phase", filter: [{ field: "project_id", is: "equal", value: project }] },
				signal,
			);
			return rows.map(({ id, title }) => ({ id, title: String(title) }));
		},
	});
}
