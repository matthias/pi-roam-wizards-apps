import { useMemo } from "react";
import { useQuery } from "../../../platform/query.ts";
import { useDisciplinesQuery } from "../../commercial-settings/queries.ts";
import { getAllTasksCatalog, getPhasesCatalog, getProjectsCatalog, getTeamMembersCatalog } from "../api.ts";
import { catalogDisciplines } from "../lib/discipline.ts";
import type { ReportBuilderState } from "../lib/report-url-state.ts";

export function useReportDetailCatalogs(state: ReportBuilderState) {
	const commercialDisciplinesQuery = useDisciplinesQuery();
	const catalogQuery = useQuery({
		queryKey: ["time-tracking", "report-catalogs"],
		queryFn: async ({ signal }) => {
			const [projects, team, tasks] = await Promise.all([
				getProjectsCatalog(signal),
				getTeamMembersCatalog(signal),
				getAllTasksCatalog(signal),
			]);
			return { projects, team, tasks };
		},
	});

	const projects = catalogQuery.data?.projects ?? [];
	const team = catalogQuery.data?.team ?? [];
	const tasks = catalogQuery.data?.tasks ?? [];

	// Phases are only enumerable per project. With projects selected we scope to
	// those; otherwise we load phases for every project so the phase filter is
	// usable on its own rather than sitting dead until a project is picked.
	const phaseSourceProjectIds = useMemo(
		() => (state.project_ids.length > 0 ? state.project_ids : projects.map((project) => project.id)),
		[projects, state.project_ids],
	);

	const phasesQuery = useQuery({
		queryKey: ["time-tracking", "report-phases", phaseSourceProjectIds],
		queryFn: async ({ signal }) => {
			const nested = await Promise.all(phaseSourceProjectIds.map((id) => getPhasesCatalog(id, signal)));
			return nested.flat();
		},
	});

	const clients = useMemo(() => {
		const names = new Set<string>();
		for (const project of projects) {
			if (project.client_name) {
				names.add(project.client_name);
			}
		}
		return [...names].sort((a, b) => a.localeCompare(b)).map((name) => ({ id: name, label: name }));
	}, [projects]);

	const projectOptions = useMemo(
		() =>
			projects.map((project) => ({
				id: project.id,
				label: project.title,
			})),
		[projects],
	);

	const phaseOptions = useMemo(
		() =>
			(phasesQuery.data ?? []).map((phase) => ({
				id: phase.id,
				label: phase.title,
			})),
		[phasesQuery.data],
	);

	const taskOptions = useMemo(() => tasks.map((task) => ({ id: task.id, label: task.title })), [tasks]);

	const userOptions = useMemo(
		() =>
			team.map((member) => ({
				id: member.id,
				label: member.full_name,
			})),
		[team],
	);

	const userNames = useMemo(() => {
		const map = new Map<string, string>();
		for (const user of userOptions) {
			map.set(user.id, user.label);
		}
		return map;
	}, [userOptions]);

	const projectTitles = useMemo(() => {
		const map = new Map<string, string>();
		for (const project of projects) {
			map.set(project.id, project.title);
		}
		return map;
	}, [projects]);

	const clientByProjectId = useMemo(() => {
		const map = new Map<string, string | null>();
		for (const project of projects) {
			map.set(project.id, project.client_name);
		}
		return map;
	}, [projects]);

	const phaseTitles = useMemo(() => {
		const map = new Map<string, string>();
		for (const phase of phaseOptions) {
			map.set(phase.id, phase.label);
		}
		return map;
	}, [phaseOptions]);

	const taskTitles = useMemo(() => {
		const map = new Map<string, string>();
		for (const task of taskOptions) {
			map.set(task.id, task.label);
		}
		return map;
	}, [taskOptions]);

	const disciplines = useMemo(
		() => catalogDisciplines(commercialDisciplinesQuery.data ?? [], state.disciplines).map((item) => item.name),
		[commercialDisciplinesQuery.data, state.disciplines],
	);

	return {
		clients,
		disciplines,
		projectOptions,
		phaseOptions,
		taskOptions,
		userOptions,
		userNames,
		projectTitles,
		clientByProjectId,
		phaseTitles,
		taskTitles,
	};
}
