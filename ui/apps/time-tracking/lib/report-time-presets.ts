import {
	endOfDay,
	endOfMonth,
	endOfQuarter,
	endOfWeek,
	endOfYear,
	format,
	startOfDay,
	startOfMonth,
	startOfQuarter,
	startOfWeek,
	startOfYear,
	subMonths,
	subQuarters,
	subWeeks,
	subYears,
} from "date-fns";
import type { ReportGroupBy } from "../api.ts";

export type DatePresetId =
	| "day"
	| "week"
	| "month"
	| "quarter"
	| "year"
	| "last_week"
	| "last_month"
	| "last_quarter"
	| "last_year"
	| "custom";

export const DATE_PRESET_IDS: DatePresetId[] = [
	"day",
	"week",
	"month",
	"quarter",
	"year",
	"last_week",
	"last_month",
	"last_quarter",
	"last_year",
	"custom",
];

export const REPORT_GROUP_BY_OPTIONS: ReportGroupBy[] = [
	"client",
	"project",
	"phase",
	"user",
	"discipline",
	"task",
	"day",
	"week",
	"month",
	"quarter",
];

export const DEFAULT_GROUP_BY: ReportGroupBy[] = ["client", "project", "user"];

/** Deeper nesting than this stops being readable in the grouped table. */
export const MAX_REPORT_GROUP_BY = 3;

function iso(date: Date): string {
	return format(date, "yyyy-MM-dd");
}

export function resolveDatePreset(preset: DatePresetId, now = new Date()): { date_from: string; date_to: string } {
	switch (preset) {
		case "day":
			return { date_from: iso(startOfDay(now)), date_to: iso(endOfDay(now)) };
		case "week":
			return {
				date_from: iso(startOfWeek(now, { weekStartsOn: 1 })),
				date_to: iso(endOfWeek(now, { weekStartsOn: 1 })),
			};
		case "month":
			return {
				date_from: iso(startOfMonth(now)),
				date_to: iso(endOfMonth(now)),
			};
		case "quarter":
			return {
				date_from: iso(startOfQuarter(now)),
				date_to: iso(endOfQuarter(now)),
			};
		case "year":
			return {
				date_from: iso(startOfYear(now)),
				date_to: iso(endOfYear(now)),
			};
		case "last_week": {
			const last = subWeeks(now, 1);
			return {
				date_from: iso(startOfWeek(last, { weekStartsOn: 1 })),
				date_to: iso(endOfWeek(last, { weekStartsOn: 1 })),
			};
		}
		case "last_month": {
			const last = subMonths(now, 1);
			return {
				date_from: iso(startOfMonth(last)),
				date_to: iso(endOfMonth(last)),
			};
		}
		case "last_quarter": {
			const last = subQuarters(now, 1);
			return {
				date_from: iso(startOfQuarter(last)),
				date_to: iso(endOfQuarter(last)),
			};
		}
		case "last_year": {
			const last = subYears(now, 1);
			return {
				date_from: iso(startOfYear(last)),
				date_to: iso(endOfYear(last)),
			};
		}
		default:
			return {
				date_from: iso(startOfMonth(now)),
				date_to: iso(endOfMonth(now)),
			};
	}
}
