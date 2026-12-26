import { FileDown, FileSpreadsheet, FileText, Trash2 } from "lucide-react";
import { useTranslation } from "../../../../platform/i18n.ts";
import { Button } from "../../../../ui-core/components/ui/button.tsx";
import type { SavedTimeReportSnapshotListItem } from "../../api.ts";
import { formatReportDate } from "../../lib/format-report-range.ts";

export interface ReportSnapshotListItemProps {
	item: SavedTimeReportSnapshotListItem;
	onDelete: () => void;
	onDownload: (format: "csv" | "xlsx" | "pdf") => void;
	onEdit: () => void;
}

export function ReportSnapshotListItem({ item, onEdit, onDownload, onDelete }: ReportSnapshotListItemProps) {
	const { t, i18n } = useTranslation("time-tracking");

	return (
		<li className="rounded-md border border-border-soft px-3 py-2">
			<div className="flex items-start justify-between gap-3">
				<button className="min-w-0 flex-1 text-left" onClick={onEdit} type="button">
					<div className="truncate font-medium text-sm">{item.version_label}</div>
					<div className="text-muted-foreground text-xs">
						{formatReportDate(item.as_of_date, i18n.language)}
						<span className="text-border"> · </span>
						{item.total_hours.toLocaleString(i18n.language, {
							maximumFractionDigits: 2,
						})}{" "}
						{t("reports.hoursUnit")}
					</div>
				</button>
				<div className="flex shrink-0 items-center gap-0.5">
					<Button
						aria-label={t("reports.exportCsv")}
						onClick={() => onDownload("csv")}
						title={t("reports.exportCsv")}
						size="icon"
						type="button"
						variant="ghost"
					>
						<FileText className="size-3.5" />
					</Button>
					<Button
						aria-label={t("reports.exportXlsx")}
						onClick={() => onDownload("xlsx")}
						title={t("reports.exportXlsx")}
						size="icon"
						type="button"
						variant="ghost"
					>
						<FileSpreadsheet className="size-3.5" />
					</Button>
					<Button
						aria-label={t("reports.exportPdf")}
						onClick={() => onDownload("pdf")}
						title={t("reports.exportPdf")}
						size="icon"
						type="button"
						variant="ghost"
					>
						<FileDown className="size-3.5" />
					</Button>
					<Button
						aria-label={t("reports.delete")}
						onClick={onDelete}
						title={t("reports.delete")}
						size="icon"
						type="button"
						variant="ghost"
					>
						<Trash2 className="size-3.5 text-destructive" />
					</Button>
				</div>
			</div>
		</li>
	);
}
