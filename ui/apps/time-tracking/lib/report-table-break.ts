import type { ReportGroupBy } from "../api.ts";

export interface TableBreakOptions {
	/**
	 * Entries mode: every group_by is a section heading; the leaf column is
	 * always the entry date (not taken from group_by).
	 */
	leafIsImplicit?: boolean;
}

function parentDimensions(groupBy: ReportGroupBy[], options?: TableBreakOptions): ReportGroupBy[] {
	if (options?.leafIsImplicit) {
		return groupBy;
	}
	return groupBy.slice(0, -1);
}

/**
 * Which parent dimension opens a Heading → Table → Summary block.
 * Aggregations: must not be the last (column) dimension.
 * Entries: any group_by dimension (date is always the leaf column).
 * `null` = no separate table breaks.
 */
export function clampTableBreak(
	groupBy: ReportGroupBy[],
	tableBreak: ReportGroupBy | null | undefined,
	options?: TableBreakOptions,
): ReportGroupBy | null {
	const parents = parentDimensions(groupBy, options);
	if (parents.length === 0) {
		return null;
	}
	if (tableBreak && parents.includes(tableBreak)) {
		return tableBreak;
	}
	return null;
}

/** Default: first parent dimension — matches “Project A / table / summary”. */
export function defaultTableBreak(groupBy: ReportGroupBy[], options?: TableBreakOptions): ReportGroupBy | null {
	return parentDimensions(groupBy, options)[0] ?? null;
}

export function tableBreakDepth(
	groupBy: ReportGroupBy[],
	tableBreak: ReportGroupBy | null,
	options?: TableBreakOptions,
): number | null {
	const clamped = clampTableBreak(groupBy, tableBreak, options);
	if (clamped == null) {
		return null;
	}
	const index = groupBy.indexOf(clamped);
	return index >= 0 ? index : null;
}
