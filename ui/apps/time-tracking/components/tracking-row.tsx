import { Trash2 } from "lucide-react";
import { useTranslation } from "../../../platform/i18n.ts";
import type { TimeEntry, TrackingRow as TrackingRowType } from "../api.ts";
import { normalizeDiscipline } from "../lib/discipline.ts";
import { formatHours } from "../lib/format-hours.ts";
import { TimeEntryDayCells } from "./time-entry-cell.tsx";
import { useTimeTrackingContext } from "./time-tracking-context.tsx";
import { getTotalHoursForRow, isGeneralTrackingRow } from "./utils.ts";

interface TrackingRowProps {
	indent?: number;
	row: TrackingRowType;
	timeEntries: TimeEntry[];
	weekDays: Date[];
}

function RowLabel({
	className,
	discipline,
	onDelete,
}: {
	className?: string;
	discipline?: string;
	onDelete?: () => void;
}) {
	const { t } = useTranslation("time-tracking");
	return (
		<div className={["group/row flex w-full items-center justify-between pr-2", className].join(" ")}>
			<div className="flex items-center gap-1.5 text-muted-foreground text-sm leading-tight">
				<span className="opacity-50">↳</span> {discipline || t("general")}
			</div>
			{onDelete && (
				<button
					className="rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-destructive focus:opacity-100 group-hover/row:opacity-100"
					onClick={(e) => {
						e.stopPropagation();
						onDelete();
					}}
					title={t("deleteRow")}
					type="button"
				>
					<Trash2 className="h-3 w-3" />
				</button>
			)}
		</div>
	);
}

function MobileLabelRow({
	className,
	discipline,
	onDelete,
}: {
	className?: string;
	discipline?: string;
	onDelete?: () => void;
}) {
	return (
		<tr className="border-b bg-card md:hidden">
			<td className="px-2 py-2" colSpan={9}>
				<RowLabel className={className} discipline={discipline} onDelete={onDelete} />
			</td>
		</tr>
	);
}

export function TrackingRow({ row, weekDays, timeEntries, indent = 4 }: TrackingRowProps) {
	const ctx = useTimeTrackingContext();
	const { t } = useTranslation("time-tracking");

	const isManual = !row.id.startsWith("task-");
	const handleDelete = isManual ? () => ctx.onDeleteRow(row.id) : undefined;
	const disciplineLabel = normalizeDiscipline(row.discipline) ?? t("general");
	const totalHours = getTotalHoursForRow(row, timeEntries);
	const emptyAppearance = isGeneralTrackingRow(row) ? "add" : "stepper";

	return (
		<>
			<MobileLabelRow discipline={disciplineLabel} onDelete={handleDelete} />
			<tr className="border-b hover:bg-muted/50">
				<td className="hidden px-0.5 py-1 md:table-cell" style={{ paddingLeft: `${indent * 0.25}rem` }}>
					<RowLabel discipline={disciplineLabel} onDelete={handleDelete} />
				</td>
				<TimeEntryDayCells emptyAppearance={emptyAppearance} row={row} weekDays={weekDays} />
				<td className="hidden px-0.5 py-1 text-center font-medium text-xs md:table-cell lg:text-sm">
					{formatHours(totalHours)}
				</td>
			</tr>
		</>
	);
}
