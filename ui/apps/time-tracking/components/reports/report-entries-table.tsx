import type { ReactNode } from "react";
import { useTranslation } from "../../../../platform/i18n.ts";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "../../../../ui-core/components/ui/table.tsx";
import type { ReportGroupBy, TimeEntry } from "../../api.ts";
import { formatDayGroupLabel } from "../../lib/format-period-group.ts";
import {
	entryLabelForDimension,
	entrySortKeyForDimension,
	type ReportDimensionLabelMaps,
} from "../../lib/report-dimension-labels.ts";
import { tableBreakDepth } from "../../lib/report-table-break.ts";
import { ReportHours, ReportSectionHeading, ReportSectionSummary } from "./report-section-primitives.tsx";

const ENTRIES_BREAK_OPTS = { leafIsImplicit: true } as const;

interface EntrySectionNode {
	children: EntrySectionNode[];
	depth: number;
	dimension: ReportGroupBy;
	entries: TimeEntry[];
	hours: number;
	keyValue: string;
	label: string;
}

/**
 * Nest by every group_by dimension. The leaf table column is always the entry
 * date — group_by only drives section headings.
 */
function buildEntrySections(
	entries: TimeEntry[],
	groupBy: ReportGroupBy[],
	unresolved: string,
	locale: string,
	maps: ReportDimensionLabelMaps,
	t: (key: string, options?: Record<string, unknown>) => string,
): EntrySectionNode[] {
	if (groupBy.length === 0) {
		return [];
	}

	const parentDepths = groupBy.length;

	function nest(rows: TimeEntry[], depth: number): EntrySectionNode[] {
		if (depth >= parentDepths) {
			return [];
		}

		const dimension = groupBy[depth];
		const buckets = new Map<string, EntrySectionNode>();

		for (const entry of rows) {
			const keyValue = entrySortKeyForDimension(entry, dimension, maps) || "__null__";
			let node = buckets.get(keyValue);
			if (!node) {
				node = {
					dimension,
					depth,
					keyValue,
					label: entryLabelForDimension(entry, dimension, unresolved, locale, maps, t),
					hours: 0,
					children: [],
					entries: [],
				};
				buckets.set(keyValue, node);
			}
			node.hours += entry.hours;
			if (depth === parentDepths - 1) {
				node.entries.push(entry);
			}
		}

		const nodes = [...buckets.values()].sort((a, b) => b.hours - a.hours);

		if (depth < parentDepths - 1) {
			for (const node of nodes) {
				const childRows = rows.filter(
					(entry) => (entrySortKeyForDimension(entry, dimension, maps) || "__null__") === node.keyValue,
				);
				node.children = nest(childRows, depth + 1);
			}
		} else {
			for (const node of nodes) {
				node.entries.sort((a, b) => {
					if (a.date !== b.date) {
						return a.date.localeCompare(b.date);
					}
					return b.hours - a.hours;
				});
			}
		}

		return nodes;
	}

	return nest(entries, 0);
}

function EntriesLeafTable({
	entries,
	hoursUnit,
	locale,
	showDescription,
}: {
	entries: TimeEntry[];
	hoursUnit: string;
	locale: string;
	showDescription?: boolean;
}) {
	const { t } = useTranslation("time-tracking");

	return (
		<Table>
			<TableHeader>
				<TableRow className="hover:bg-transparent">
					<TableHead className="h-9 px-3 font-medium text-muted-foreground text-xs uppercase tracking-wide print:h-auto print:px-1.5 print:py-1">
						{t("reports.dimensions.day")}
					</TableHead>
					{showDescription ? (
						<TableHead className="h-9 px-3 font-medium text-muted-foreground text-xs uppercase tracking-wide print:h-auto print:px-1.5 print:py-1">
							{t("notes")}
						</TableHead>
					) : null}
					<TableHead className="h-9 px-3 text-right font-medium text-muted-foreground text-xs uppercase tracking-wide print:h-auto print:px-1.5 print:py-1">
						{t("reports.resultTitle")}
					</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{entries.map((entry) => {
					const note = entry.notes?.trim() || "";
					return (
						<TableRow className="border-border-soft" key={entry.id}>
							<TableCell className="w-[1%] whitespace-nowrap px-3 py-2.5 align-top text-sm print:px-1.5 print:py-0.5">
								{formatDayGroupLabel(entry.date, locale)}
							</TableCell>
							{showDescription ? (
								<TableCell className="whitespace-pre-wrap break-words px-3 py-2.5 align-top text-muted-foreground text-sm leading-relaxed print:px-1.5 print:py-0.5 print:leading-snug">
									{note || null}
								</TableCell>
							) : null}
							<TableCell className="w-[1%] whitespace-nowrap px-3 py-2.5 text-right align-top text-sm print:px-1.5 print:py-0.5">
								<ReportHours hours={entry.hours} unit={hoursUnit} />
							</TableCell>
						</TableRow>
					);
				})}
			</TableBody>
		</Table>
	);
}

interface ReportEntriesTableProps {
	clientByProjectId?: Map<string, string | null>;
	entries: TimeEntry[];
	groupBy: ReportGroupBy[];
	isLoading?: boolean;
	locale: string;
	phaseTitles?: Map<string, string>;
	projectTitles?: Map<string, string>;
	showDescription?: boolean;
	tableBreak?: ReportGroupBy | null;
	taskTitles?: Map<string, string>;
	totalCount: number;
	totalHours: number;
	userNames?: Map<string, string>;
}

export function ReportEntriesTable({
	clientByProjectId,
	entries,
	groupBy,
	isLoading,
	locale,
	phaseTitles,
	projectTitles,
	showDescription,
	tableBreak = null,
	taskTitles,
	totalCount,
	totalHours,
	userNames,
}: ReportEntriesTableProps) {
	const { t } = useTranslation("time-tracking");
	const unresolved = t("reports.ungrouped");
	const hoursUnit = t("reports.hoursUnit");
	const summaryLabel = t("reports.settings.sectionSummary");
	const maps: ReportDimensionLabelMaps = {
		clientByProjectId,
		phaseTitles,
		projectTitles,
		taskTitles,
		userNames,
	};
	const breakDepth = tableBreakDepth(groupBy, tableBreak, ENTRIES_BREAK_OPTS);
	const leafParentDepth = Math.max(0, groupBy.length - 1);

	const sections = buildEntrySections(entries, groupBy, unresolved, locale, maps, t);

	function renderFlatTable(rows: TimeEntry[]): ReactNode {
		return (
			<EntriesLeafTable entries={rows} hoursUnit={hoursUnit} locale={locale} showDescription={showDescription} />
		);
	}

	function renderNodes(nodes: EntrySectionNode[], depth: number): ReactNode {
		return (
			<div className="space-y-5 print:space-y-2">
				{nodes.map((node) => {
					const key = `${node.dimension}-${node.keyValue}-${depth}`;
					const isBreak = breakDepth === depth;
					const isLeafParent = depth === leafParentDepth;

					if (isLeafParent) {
						return (
							<section className="space-y-2" key={key}>
								<ReportSectionHeading
									hours={node.hours}
									label={node.label || unresolved}
									level={depth === breakDepth ? 0 : 1}
									unit={hoursUnit}
								/>
								{renderFlatTable(node.entries)}
								{isBreak ? (
									<ReportSectionSummary
										hours={node.hours}
										label={node.label || unresolved}
										summaryLabel={summaryLabel}
										unit={hoursUnit}
									/>
								) : null}
							</section>
						);
					}

					return (
						<section className="space-y-3" key={key}>
							<ReportSectionHeading
								hours={node.hours}
								label={node.label || unresolved}
								level={isBreak || depth === 0 ? 0 : 1}
								unit={hoursUnit}
							/>
							<div className="space-y-4 print:space-y-2">{renderNodes(node.children, depth + 1)}</div>
							{isBreak ? (
								<ReportSectionSummary
									hours={node.hours}
									label={node.label || unresolved}
									summaryLabel={summaryLabel}
									unit={hoursUnit}
								/>
							) : null}
						</section>
					);
				})}
			</div>
		);
	}

	if (isLoading) {
		return <p className="wizards-late text-muted-foreground text-sm">{t("reports.loading")}</p>;
	}

	if (entries.length === 0 || groupBy.length === 0) {
		return (
			<div className="rounded-lg border border-dashed p-8 text-center">
				<p className="font-medium text-sm">{t("reports.emptyTitle")}</p>
				<p className="mt-1 text-muted-foreground text-xs">{t("reports.emptyDescription")}</p>
			</div>
		);
	}

	return (
		<div className="space-y-4 print:space-y-2">
			<div className="flex items-baseline justify-between gap-4">
				<h2 className="font-semibold text-base">{t("reports.entriesTitle")}</h2>
				<p className="text-sm">
					<span className="text-muted-foreground">{t("total")}: </span>
					<ReportHours className="font-semibold" hours={totalHours} unit={hoursUnit} />
					<span className="ml-2 text-muted-foreground text-xs">
						({t("reports.entryCount", { count: totalCount })})
					</span>
				</p>
			</div>
			{renderNodes(sections, 0)}
		</div>
	);
}
