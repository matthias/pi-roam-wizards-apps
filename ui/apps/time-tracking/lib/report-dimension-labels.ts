import type { ReportGroupBy } from "../api.ts";
import { formatReportDimensionLabel } from "./format-period-group.ts";
import { monthGroupKey, quarterGroupKey, weekGroupKey } from "./period-group-keys.ts";

export type ReportI18nFn = (key: string, options?: Record<string, unknown>) => string;

export interface ReportDimensionLabelMaps {
	clientByProjectId?: Map<string, string | null>;
	phaseTitles?: Map<string, string>;
	projectTitles?: Map<string, string>;
	taskTitles?: Map<string, string>;
	userNames?: Map<string, string>;
}

/** Fields needed to resolve a grouping label for an entry or snapshot row. */
export interface ReportDimensionEntry {
	date: string;
	discipline?: string | null;
	labels?: Record<string, string | null>;
	manual_phase_title?: string | null;
	manual_project_title?: string | null;
	manual_task_title?: string | null;
	phase_id?: string | null;
	project_id?: string | null;
	task_id?: string | null;
	user_id: string;
}

export function keyFieldForDimension(dimension: ReportGroupBy): string {
	switch (dimension) {
		case "user":
			return "user_id";
		case "project":
			return "project_id";
		case "phase":
			return "phase_id";
		case "task":
			return "task_id";
		case "day":
			return "date";
		case "week":
			return "week_start";
		case "month":
			return "month_start";
		case "quarter":
			return "quarter_start";
		case "client":
			return "client_name";
		case "discipline":
			return "discipline";
		default:
			return dimension;
	}
}

export function entrySortKeyForDimension(
	entry: ReportDimensionEntry,
	dimension: ReportGroupBy,
	maps: ReportDimensionLabelMaps,
): string {
	switch (dimension) {
		case "user":
			return entry.user_id;
		case "project":
			return entry.project_id ?? entry.manual_project_title ?? "";
		case "phase":
			return entry.phase_id ?? entry.manual_phase_title ?? "";
		case "task":
			return entry.task_id ?? entry.manual_task_title ?? "";
		case "client":
			return entry.project_id ? (maps.clientByProjectId?.get(entry.project_id) ?? "") : "";
		case "discipline":
			return entry.discipline ?? "";
		case "day":
			return entry.date;
		case "week":
			return weekGroupKey(entry.date);
		case "month":
			return monthGroupKey(entry.date);
		case "quarter":
			return quarterGroupKey(entry.date);
		default:
			return "";
	}
}

export function entryLabelForDimension(
	entry: ReportDimensionEntry,
	dimension: ReportGroupBy,
	unresolved: string,
	locale: string,
	maps: ReportDimensionLabelMaps,
	t: ReportI18nFn,
): string {
	const field = keyFieldForDimension(dimension);
	const fromLabels = entry.labels?.[field];
	if (fromLabels) {
		return formatReportDimensionLabel(dimension, fromLabels, unresolved, locale, t);
	}

	switch (dimension) {
		case "user":
			return maps.userNames?.get(entry.user_id) ?? entry.user_id;
		case "project":
			return (
				(entry.project_id && maps.projectTitles?.get(entry.project_id)) || entry.manual_project_title || unresolved
			);
		case "phase":
			return (entry.phase_id && maps.phaseTitles?.get(entry.phase_id)) || entry.manual_phase_title || unresolved;
		case "task":
			return (entry.task_id && maps.taskTitles?.get(entry.task_id)) || entry.manual_task_title || unresolved;
		case "client": {
			if (!entry.project_id) {
				return unresolved;
			}
			return maps.clientByProjectId?.get(entry.project_id) || unresolved;
		}
		case "discipline":
			return entry.discipline?.trim() || unresolved;
		case "day":
			return formatReportDimensionLabel("day", entry.date, unresolved, locale, t);
		case "week":
			return formatReportDimensionLabel("week", weekGroupKey(entry.date), unresolved, locale, t);
		case "month":
			return formatReportDimensionLabel("month", monthGroupKey(entry.date), unresolved, locale, t);
		case "quarter":
			return formatReportDimensionLabel("quarter", quarterGroupKey(entry.date), unresolved, locale, t);
		default:
			return unresolved;
	}
}
