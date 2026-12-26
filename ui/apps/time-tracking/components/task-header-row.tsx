import { useTranslation } from "../../../platform/i18n.ts";
import type { TimeEntry, TrackingRow as TrackingRowType } from "../api.ts";
import { formatHours } from "../lib/format-hours.ts";
import { TimeEntryDayCells } from "./time-entry-cell.tsx";
import { TrackingEntityLink, taskDetailPath } from "./tracking-entity-link.tsx";
import { getTotalHoursForRow } from "./utils.ts";

interface TaskHeaderRowProps {
	indent: number;
	row: TrackingRowType;
	taskTitle: string;
	timeEntries: TimeEntry[];
	weekDays: Date[];
}

export function TaskHeaderRow({ indent, row, taskTitle, timeEntries, weekDays }: TaskHeaderRowProps) {
	const { t } = useTranslation("time-tracking");
	const totalHours = getTotalHoursForRow(row, timeEntries);
	const label = (
		<div className="flex items-center gap-1 font-medium text-foreground text-sm">
			<span>{taskTitle}</span>
			{row.task_id ? (
				<TrackingEntityLink
					ariaLabel={t("links.openTask", { title: taskTitle })}
					href={taskDetailPath(row.task_id)}
				/>
			) : null}
		</div>
	);

	return (
		<>
			<tr className="border-b bg-muted/10 md:hidden">
				<td className="px-2 py-1" colSpan={9}>
					{label}
				</td>
			</tr>
			<tr className="border-b bg-muted/10 hover:bg-muted/50">
				<td className="hidden px-2 py-1 md:table-cell" style={{ paddingLeft: `${indent * 0.25}rem` }}>
					{label}
				</td>
				<TimeEntryDayCells emptyAppearance="add" row={row} weekDays={weekDays} />
				<td className="hidden px-0.5 py-1 text-center font-medium text-xs md:table-cell lg:text-sm">
					{totalHours > 0 ? formatHours(totalHours) : ""}
				</td>
			</tr>
		</>
	);
}
