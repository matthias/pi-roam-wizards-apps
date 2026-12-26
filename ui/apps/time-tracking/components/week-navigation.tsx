import { addDays, addWeeks, getISOWeek, startOfWeek, subWeeks } from "date-fns";
import type { ReactNode } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { formatDayRange } from "../lib/format-day-range.ts";
import { TimeTrackingToolbar } from "./time-tracking-toolbar.tsx";

interface WeekNavigationProps {
	/** Right-aligned cluster — same slot the calendar toolbar uses. */
	actions?: ReactNode;
	currentWeek: Date;
	onWeekChange: (week: Date) => void;
}

export function WeekNavigation({ actions, currentWeek, onWeekChange }: WeekNavigationProps) {
	const { i18n } = useTranslation("time-tracking");
	const weekStart = startOfWeek(currentWeek, { weekStartsOn: 1 });

	return (
		<TimeTrackingToolbar
			actions={actions}
			label={formatDayRange(weekStart, addDays(weekStart, 6), i18n.language)}
			onNext={() => onWeekChange(addWeeks(currentWeek, 1))}
			onPrev={() => onWeekChange(subWeeks(currentWeek, 1))}
			onToday={() => onWeekChange(new Date())}
			weekNumber={getISOWeek(weekStart)}
		/>
	);
}
