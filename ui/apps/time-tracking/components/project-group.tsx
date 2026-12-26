import { Fragment } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { STANDALONE_TASKS, type TimeEntry, type TrackingRow as TrackingRowType } from "../api.ts";
import { TaskHeaderRow } from "./task-header-row.tsx";
import { projectDetailPath, TrackingEntityLink } from "./tracking-entity-link.tsx";
import { TrackingRow } from "./tracking-row.tsx";
import { generalRowForTaskGroup, namedDisciplineRows } from "./utils.ts";

interface ProjectGroupProps {
	clientName: string;
	projectId: string;
	projectTitle: string;
	rows: TrackingRowType[];
	timeEntries: TimeEntry[];
	weekDays: Date[];
}

export function ProjectGroup({ projectId, clientName, projectTitle, rows, weekDays, timeEntries }: ProjectGroupProps) {
	const { t } = useTranslation("time-tracking");
	const project = rows[0]?.project_id;
	const linked = project && project !== STANDALONE_TASKS ? project : null;
	const phases = new Map<
		string,
		{
			phaseTitle: string;
			tasks: Map<string, { taskTitle: string; rows: TrackingRowType[] }>;
			rows: TrackingRowType[];
		}
	>();

	for (const row of rows) {
		const phaseKey = row.phase_id ?? row.phase_title ?? "__none__";
		if (!phases.has(phaseKey)) {
			phases.set(phaseKey, {
				phaseTitle: row.phase_title ?? "",
				tasks: new Map(),
				rows: [],
			});
		}
		const phase = phases.get(phaseKey)!;

		if (row.type === "task") {
			const taskKey = row.task_id ?? row.task_title ?? "__none__";
			if (!phase.tasks.has(taskKey)) {
				phase.tasks.set(taskKey, { taskTitle: row.task_title ?? "", rows: [] });
			}
			phase.tasks.get(taskKey)!.rows.push(row);
		} else {
			// project or phase level row
			phase.rows.push(row);
		}
	}

	return (
		<Fragment key={projectId}>
			{/* Project Header */}
			<tr className="border-t border-t-border bg-muted/50">
				<td className="px-2 pt-6 pb-1" colSpan={9}>
					<div className="text-sm leading-tight lg:text-base">
						<span className="inline-flex items-center gap-1">
							<span className="font-semibold">{projectTitle}</span>
							{linked ? (
								<TrackingEntityLink
									ariaLabel={t("links.openProject", { title: projectTitle })}
									href={projectDetailPath(linked)}
								/>
							) : null}
						</span>
						{clientName ? (
							<>
								{" / "}
								<span className="font-light text-muted-foreground text-xs lg:text-sm">{clientName}</span>
							</>
						) : null}
					</div>
				</td>
			</tr>

			{Array.from(phases.entries()).map(([phaseKey, phase]) => (
				<Fragment key={phaseKey}>
					{/* Phase Header (only if it has a real phase title) */}
					{phaseKey !== "__none__" && (
						<tr className="border-b bg-muted/20">
							<td className="px-2 py-1.5" colSpan={9}>
								<div className="font-medium text-muted-foreground text-xs">{phase.phaseTitle}</div>
							</td>
						</tr>
					)}

					{/* Phase-level rows */}
					{phase.rows.map((row) => (
						<TrackingRow indent={4} key={row.id} row={row} timeEntries={timeEntries} weekDays={weekDays} />
					))}

					{/* Tasks */}
					{Array.from(phase.tasks.entries()).map(([taskKey, task]) => {
						const namedRows = namedDisciplineRows(task.rows);
						const generalRow = generalRowForTaskGroup(task.rows);

						return (
							<Fragment key={taskKey}>
								{taskKey !== "__none__" && generalRow ? (
									<TaskHeaderRow
										indent={4}
										row={generalRow}
										taskTitle={task.taskTitle}
										timeEntries={timeEntries}
										weekDays={weekDays}
									/>
								) : null}
								{(taskKey === "__none__" ? task.rows : namedRows).map((row) => (
									<TrackingRow
										indent={8}
										key={row.id}
										row={row}
										timeEntries={timeEntries}
										weekDays={weekDays}
									/>
								))}
							</Fragment>
						);
					})}
				</Fragment>
			))}
		</Fragment>
	);
}
