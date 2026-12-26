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
import { cn } from "../../../../ui-core/utils.ts";
import type { ReportGroupBy, TimeEntrySummarizeGroup } from "../../api.ts";
import { formatReportDimensionLabel } from "../../lib/format-period-group.ts";
import { keyFieldForDimension } from "../../lib/report-dimension-labels.ts";
import { serializeReportGroupKey } from "../../lib/report-group-key.ts";
import { tableBreakDepth } from "../../lib/report-table-break.ts";
import { ReportHours, ReportSectionHeading, ReportSectionSummary } from "./report-section-primitives.tsx";

interface NestedNode {
	children: NestedNode[];
	depth: number;
	dimension: ReportGroupBy;
	hours: number;
	keyPath: Record<string, string | null>;
	keyValue: string | null;
	label: string;
	summary?: string;
}

function buildTree(
	groups: TimeEntrySummarizeGroup[],
	groupBy: ReportGroupBy[],
	unresolvedLabel: string,
	locale: string,
	t: (key: string, options?: Record<string, unknown>) => string,
	summaries?: Map<string, string>,
): NestedNode[] {
	if (groupBy.length === 0) {
		return [];
	}

	function nest(
		rows: TimeEntrySummarizeGroup[],
		depth: number,
		parentKeyPath: Record<string, string | null>,
	): NestedNode[] {
		const dimension = groupBy[depth];
		const field = keyFieldForDimension(dimension);
		const buckets = new Map<string, NestedNode>();

		for (const row of rows) {
			const keyValue = row.key[field] ?? null;
			const mapKey = keyValue ?? "__null__";
			let node = buckets.get(mapKey);
			if (!node) {
				const label = formatReportDimensionLabel(
					dimension,
					row.labels[field] ?? keyValue,
					unresolvedLabel,
					locale,
					t,
				);
				const keyPath = { ...parentKeyPath, [field]: keyValue };
				const isLeaf = depth === groupBy.length - 1;
				node = {
					dimension,
					depth,
					keyValue,
					keyPath,
					label,
					hours: 0,
					children: [],
					summary: isLeaf && summaries ? summaries.get(serializeReportGroupKey(row.key)) : undefined,
				};
				buckets.set(mapKey, node);
			}
			node.hours += row.hours;
		}

		const nodes = [...buckets.values()].sort((a, b) => b.hours - a.hours);

		if (depth < groupBy.length - 1) {
			for (const node of nodes) {
				const childRows = rows.filter((row) => {
					const value = row.key[field] ?? null;
					return value === node.keyValue;
				});
				node.children = nest(childRows, depth + 1, node.keyPath);
			}
		}

		return nodes;
	}

	return nest(groups, 0, {});
}

function resolveUserLabels(nodes: NestedNode[], userNames?: Map<string, string>): NestedNode[] {
	return nodes.map((node) => ({
		...node,
		label:
			node.dimension === "user" && node.keyValue && userNames
				? (userNames.get(node.keyValue) ?? node.label)
				: node.label,
		children: resolveUserLabels(node.children, userNames),
	}));
}

function LeafTable({
	columnLabel,
	hoursUnit,
	rows,
	showDescriptionSummary,
}: {
	columnLabel: string;
	hoursUnit: string;
	rows: NestedNode[];
	showDescriptionSummary?: boolean;
}) {
	const { t } = useTranslation("time-tracking");

	return (
		<Table>
			<TableHeader>
				<TableRow className="hover:bg-transparent">
					<TableHead className="h-9 px-3 font-medium text-muted-foreground text-xs uppercase tracking-wide print:h-auto print:px-1.5 print:py-1">
						{columnLabel}
					</TableHead>
					<TableHead className="h-9 px-3 text-right font-medium text-muted-foreground text-xs uppercase tracking-wide print:h-auto print:px-1.5 print:py-1">
						{t("reports.resultTitle")}
					</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{rows.map((row) => (
					<TableRow className="border-border-soft" key={`${row.keyValue ?? "null"}`}>
						<TableCell className="px-3 py-2.5 text-sm print:px-1.5 print:py-0.5">
							<span className="block truncate">{row.label}</span>
							{showDescriptionSummary && row.summary ? (
								<p className="mt-1 text-muted-foreground text-xs leading-relaxed print:mt-0.5 print:leading-snug">
									{row.summary}
								</p>
							) : null}
						</TableCell>
						<TableCell className="px-3 py-2.5 text-right text-sm print:px-1.5 print:py-0.5">
							<ReportHours hours={row.hours} unit={hoursUnit} />
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

interface ReportGroupedTableProps {
	groupBy: ReportGroupBy[];
	groups: TimeEntrySummarizeGroup[];
	isLoading?: boolean;
	showDescriptionSummary?: boolean;
	summaries?: Map<string, string>;
	tableBreak?: ReportGroupBy | null;
	totalHours: number;
	userNames?: Map<string, string>;
}

export function ReportGroupedTable({
	groupBy,
	groups,
	isLoading,
	showDescriptionSummary,
	summaries,
	tableBreak = null,
	totalHours,
	userNames,
}: ReportGroupedTableProps) {
	const { t, i18n } = useTranslation("time-tracking");
	const unresolved = t("reports.ungrouped");
	const hoursUnit = t("reports.hoursUnit");
	const summaryLabel = t("reports.settings.sectionSummary");
	const breakDepth = tableBreakDepth(groupBy, tableBreak);
	const lastDepth = groupBy.length - 1;
	const leafParentDepth = Math.max(0, lastDepth - 1);
	const columnDimension = groupBy[lastDepth];

	const resolvedTree = resolveUserLabels(
		buildTree(groups, groupBy, unresolved, i18n.language, t, showDescriptionSummary ? summaries : undefined),
		userNames,
	);

	function renderNodes(nodes: NestedNode[], depth: number): ReactNode {
		if (nodes.length === 0) {
			return null;
		}

		// Single-dimension report: one flat table.
		if (groupBy.length === 1 && depth === 0) {
			return (
				<LeafTable
					columnLabel={t(`reports.dimensions.${columnDimension}`)}
					hoursUnit={hoursUnit}
					rows={nodes}
					showDescriptionSummary={showDescriptionSummary}
				/>
			);
		}

		return (
			<div className="space-y-5 print:space-y-2">
				{nodes.map((node) => {
					const key = `${node.dimension}-${node.keyValue ?? "null"}-${depth}`;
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
								<LeafTable
									columnLabel={t(`reports.dimensions.${columnDimension}`)}
									hoursUnit={hoursUnit}
									rows={node.children}
									showDescriptionSummary={showDescriptionSummary}
								/>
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
							<div className={cn("space-y-4 print:space-y-2", isBreak && "pl-0")}>
								{renderNodes(node.children, depth + 1)}
							</div>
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

	if (groups.length === 0 || groupBy.length === 0) {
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
				<h2 className="font-semibold text-base">{t("reports.resultTitle")}</h2>
				<p className="text-sm">
					<span className="text-muted-foreground">{t("total")}: </span>
					<ReportHours className="font-semibold" hours={totalHours} unit={hoursUnit} />
				</p>
			</div>
			{renderNodes(resolvedTree, 0)}
		</div>
	);
}
