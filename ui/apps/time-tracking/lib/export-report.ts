import writeXlsxFile from "write-excel-file/browser";
import type { ReportGroupBy, SavedTimeReportSnapshotPayload, TimeEntrySummarizeGroup } from "../api.ts";
import { formatReportDimensionLabel } from "./format-period-group.ts";
import { printHtmlDocument } from "./print-report.ts";
import {
	entryLabelForDimension,
	keyFieldForDimension,
	type ReportDimensionEntry,
	type ReportDimensionLabelMaps,
	type ReportI18nFn,
} from "./report-dimension-labels.ts";
import { serializeReportGroupKey } from "./report-group-key.ts";

export interface ReportExportTable {
	headers: string[];
	hoursColumnIndex: number;
	rows: string[][];
}

export interface BuildReportExportTableInput {
	entries?: Array<ReportDimensionEntry & { hours: number; notes: string | null }>;
	groupBy: ReportGroupBy[];
	groupSummaries?: Map<string, string> | Record<string, string>;
	groups?: TimeEntrySummarizeGroup[];
	locale: string;
	maps?: ReportDimensionLabelMaps;
	reportType: "aggregations" | "entries";
	showDescription?: boolean;
	showDescriptionSummary?: boolean;
	t: ReportI18nFn;
}

function escapeCsvValue(val: string | number | null | undefined): string {
	if (val == null) {
		return "";
	}
	const s = String(val);
	if (s.includes(",") || s.includes('"') || s.includes("\n")) {
		return `"${s.replace(/"/g, '""')}"`;
	}
	return s;
}

function downloadBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	a.click();
	URL.revokeObjectURL(url);
}

function formatExportHours(hours: number): string {
	return String(Number(hours.toFixed(2)));
}

function summaryLookup(summaries?: Map<string, string> | Record<string, string>): Map<string, string> {
	if (!summaries) {
		return new Map();
	}
	return summaries instanceof Map ? summaries : new Map(Object.entries(summaries));
}

function dimensionHeader(dimension: ReportGroupBy, t: ReportI18nFn): string {
	return t(`reports.dimensions.${dimension}`);
}

function entriesTable(input: BuildReportExportTableInput): ReportExportTable {
	const unresolved = input.t("reports.ungrouped");
	const maps = input.maps ?? {};
	const includeNotes = input.showDescription !== false;
	const includeDayColumn = !input.groupBy.includes("day");

	const headers = [
		...input.groupBy.map((dimension) => dimensionHeader(dimension, input.t)),
		...(includeDayColumn ? [input.t("reports.dimensions.day")] : []),
		...(includeNotes ? [input.t("notes")] : []),
		input.t("reports.resultTitle"),
	];

	const rows = (input.entries ?? []).map((entry) => {
		const cells = input.groupBy.map((dimension) =>
			entryLabelForDimension(entry, dimension, unresolved, input.locale, maps, input.t),
		);
		if (includeDayColumn) {
			cells.push(formatReportDimensionLabel("day", entry.date, unresolved, input.locale, input.t));
		}
		if (includeNotes) {
			cells.push(entry.notes?.trim() ?? "");
		}
		cells.push(formatExportHours(entry.hours));
		return cells;
	});

	return { headers, hoursColumnIndex: headers.length - 1, rows };
}

function aggregationsTable(input: BuildReportExportTableInput): ReportExportTable {
	const unresolved = input.t("reports.ungrouped");
	const includeSummary = Boolean(input.showDescriptionSummary);
	const lookups = summaryLookup(input.groupSummaries);

	const headers = [
		...input.groupBy.map((dimension) => dimensionHeader(dimension, input.t)),
		input.t("reports.resultTitle"),
		...(includeSummary ? [input.t("reports.settings.sectionSummary")] : []),
	];

	const rows = (input.groups ?? []).map((group) => {
		const cells = input.groupBy.map((dimension) => {
			const field = keyFieldForDimension(dimension);
			const raw = group.labels[field] ?? group.key[field] ?? null;
			return formatReportDimensionLabel(dimension, raw, unresolved, input.locale, input.t);
		});
		cells.push(formatExportHours(group.hours));
		if (includeSummary) {
			cells.push(lookups.get(serializeReportGroupKey(group.key)) ?? "");
		}
		return cells;
	});

	return {
		headers,
		hoursColumnIndex: input.groupBy.length,
		rows,
	};
}

export function buildExportTable(input: BuildReportExportTableInput): ReportExportTable {
	if (input.reportType === "entries") {
		return entriesTable(input);
	}
	return aggregationsTable(input);
}

export function buildExportTableFromLive(input: BuildReportExportTableInput): ReportExportTable {
	return buildExportTable(input);
}

export function buildExportTableFromPayload(
	payload: SavedTimeReportSnapshotPayload,
	options: {
		locale: string;
		maps?: ReportDimensionLabelMaps;
		t: ReportI18nFn;
	},
): ReportExportTable {
	return buildExportTable({
		reportType: payload.report_type,
		groupBy: payload.group_by,
		entries: payload.entries,
		groups: payload.groups,
		groupSummaries: payload.group_summaries,
		showDescription: payload.show_description,
		showDescriptionSummary: payload.show_description_summary,
		locale: options.locale,
		maps: options.maps,
		t: options.t,
	});
}

function tableToLines(table: ReportExportTable): string[][] {
	return [table.headers, ...table.rows];
}

export function exportReportAsCsv(table: ReportExportTable, filename: string): void {
	const csv = tableToLines(table)
		.map((line) => line.map(escapeCsvValue).join(","))
		.join("\n");
	downloadBlob(
		new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }),
		filename.endsWith(".csv") ? filename : `${filename}.csv`,
	);
}

export async function exportReportAsExcel(table: ReportExportTable, filename: string): Promise<void> {
	const lines = [
		table.headers,
		...table.rows.map((row) => row.map((cell, index) => (index === table.hoursColumnIndex ? Number(cell) : cell))),
	];
	await writeXlsxFile(lines, { sheet: "Report" }).toFile(filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
}

function escapeHtml(value: string): string {
	return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const SNAPSHOT_PDF_CSS = `
  @page { size: auto; margin: 14mm; }
  html, body { height: auto; overflow: visible; margin: 0; }
  body { font: 12px/1.45 system-ui, sans-serif; color: #111; padding: 8mm; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  p { color: #555; margin: 0 0 16px; }
  table { border-collapse: collapse; width: 100%; break-inside: auto; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th, td { border-bottom: 1px solid #ddd; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { font-size: 11px; text-transform: uppercase; letter-spacing: .02em; color: #666; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  td.wrap { white-space: pre-wrap; word-break: break-word; }
`;

/** Print a table document so the user can Save as PDF (snapshots / fallback). */
export function exportReportAsPdf(table: ReportExportTable, title: string, meta?: string): void {
	const html = `<!doctype html><html><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title>
<style>${SNAPSHOT_PDF_CSS}</style></head><body>
<h1>${escapeHtml(title)}</h1>
${meta ? `<p>${escapeHtml(meta)}</p>` : ""}
<table><thead><tr>${table.headers.map((c) => `<th>${escapeHtml(c)}</th>`).join("")}</tr></thead>
<tbody>${table.rows
		.map((line) => {
			const cells = line.map((value, index) => {
				const text = escapeHtml(value);
				if (index === table.hoursColumnIndex) {
					return `<td class="num">${text}</td>`;
				}
				return `<td class="wrap">${text}</td>`;
			});
			return `<tr>${cells.join("")}</tr>`;
		})
		.join("")}</tbody></table>
</body></html>`;

	printHtmlDocument(html);
}

const SHEET_PDF_EXTRA_CSS = `
  @page { size: auto; margin: 14mm; }
  html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
  body { margin: 0; padding: 0; }
  .print\\:hidden { display: none !important; }
  .hidden.print\\:block, .print\\:block { display: block !important; }
  .time-tracking-report-heading-edit { display: none !important; }
  .time-tracking-report-heading-title { display: block !important; }
  .time-tracking-report-heading-notes { display: block !important; white-space: pre-wrap; }
  .time-tracking-report-letterhead { display: grid !important; grid-template-columns: 1fr 1fr; }
  [data-slot="table-container"] { overflow: visible !important; }
  table { break-inside: auto !important; page-break-inside: auto !important; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  thead { display: table-header-group; }
  td.whitespace-nowrap { white-space: nowrap !important; width: 1%; }
  td.whitespace-pre-wrap { white-space: pre-wrap !important; }
`;

/** Print the on-screen report sheet so Save as PDF matches the current view. */
export function exportReportSheetAsPdf(title: string): void {
	const sheet = document.querySelector(".time-tracking-report-sheet");
	if (!(sheet instanceof HTMLElement)) {
		throw new Error("Report sheet is not on the page");
	}
	const styles = [...document.querySelectorAll('link[rel="stylesheet"], style')]
		.map((node) => node.outerHTML)
		.join("\n");
	const html = `<!doctype html><html><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title>
${styles}
<style>${SHEET_PDF_EXTRA_CSS}</style>
</head><body>
<main class="wizards-ui time-tracking-report-print">${sheet.outerHTML}</main>
</body></html>`;
	printHtmlDocument(html);
}
