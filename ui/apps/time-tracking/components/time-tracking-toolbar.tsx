import { CalendarDays, ChevronLeft, ChevronRight, Table2 } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";

export type ViewMode = "table" | "calendar";

interface TimeTrackingToolbarProps {
	/** Right-aligned cluster (view switch, span switch, overlay menu, …). */
	actions?: ReactNode;
	label: ReactNode;
	onNext: () => void;
	onPrev: () => void;
	onToday: () => void;
	/** ISO calendar week of the first visible day, shown muted after the label. */
	weekNumber?: number;
}

/**
 * The one toolbar both the timesheet table and the calendar sit under:
 * prev / next / today, then the range label, then a right-aligned action
 * cluster. Keeping it shared is what makes the two views feel like one page.
 */
export function TimeTrackingToolbar({ actions, label, onNext, onPrev, onToday, weekNumber }: TimeTrackingToolbarProps) {
	const { t } = useTranslation("time-tracking");

	return (
		<div className="mb-3 flex flex-wrap items-center gap-2">
			<Button onClick={onPrev} size="icon-sm" variant="outline">
				<ChevronLeft className="h-4 w-4" />
			</Button>
			<Button onClick={onNext} size="icon-sm" variant="outline">
				<ChevronRight className="h-4 w-4" />
			</Button>
			<Button onClick={onToday} size="sm" variant="outline">
				{t("today")}
			</Button>
			<div className="font-semibold text-sm sm:text-base">
				{label}
				{weekNumber ? (
					<span className="ml-2 font-normal text-muted-foreground">{t("weekNumber", { week: weekNumber })}</span>
				) : null}
			</div>
			{actions ? <div className="ml-auto flex items-center gap-2">{actions}</div> : null}
		</div>
	);
}

/** Segmented control shell — matches the h-8 of the toolbar's buttons. */
export function SegmentedGroup({ children }: { children: ReactNode }) {
	return (
		<div className="flex h-8 items-center gap-0.5 rounded-full bg-(--track) p-0.5 ring-1 ring-(--ui-edge)">
			{children}
		</div>
	);
}

export function SegmentedButton({
	active,
	children,
	label,
	onClick,
}: {
	active: boolean;
	children: ReactNode;
	label?: string;
	onClick: () => void;
}) {
	return (
		<button
			aria-label={label}
			className={[
				"flex h-7 items-center rounded-full px-2.5 text-xs transition-colors",
				active
					? "bg-background font-medium text-foreground shadow-sm"
					: "text-muted-foreground hover:text-foreground",
			].join(" ")}
			onClick={onClick}
			title={label}
			type="button"
		>
			{children}
		</button>
	);
}

export function ViewSwitch({ onChange, view }: { onChange: (view: ViewMode) => void; view: ViewMode }) {
	const { t } = useTranslation("time-tracking");

	return (
		<SegmentedGroup>
			<SegmentedButton active={view === "table"} label={t("calendar.viewTable")} onClick={() => onChange("table")}>
				<Table2 className="h-3.5 w-3.5" />
			</SegmentedButton>
			<SegmentedButton
				active={view === "calendar"}
				label={t("calendar.viewCalendar")}
				onClick={() => onChange("calendar")}
			>
				<CalendarDays className="h-3.5 w-3.5" />
			</SegmentedButton>
		</SegmentedGroup>
	);
}
