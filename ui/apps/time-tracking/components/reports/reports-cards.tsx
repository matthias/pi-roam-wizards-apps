import { useTranslation } from "../../../../platform/i18n.ts";
import { adminListCardsGridClassName } from "../../../../ui-core/components/admin/list/admin-list-cards-grid.ts";
import { cn } from "../../../../ui-core/utils.ts";
import type { SavedTimeReport } from "../../api.ts";

type TableSize = "compact" | "normal";

interface ReportsCardsProps {
	onCardClick: (report: SavedTimeReport) => void;
	reports: SavedTimeReport[];
	tableSize: TableSize;
}

export function ReportsCards({ reports, tableSize, onCardClick }: ReportsCardsProps) {
	const { t } = useTranslation("time-tracking");

	return (
		<div className={adminListCardsGridClassName(tableSize)}>
			{reports.map((report) => (
				<button
					className={cn("ui-card-raised text-left", tableSize === "compact" ? "p-3" : "p-4")}
					key={report.id}
					onClick={() => onCardClick(report)}
					type="button"
				>
					<p className="font-medium">{report.title}</p>
					<p className={`text-muted-foreground text-sm ${tableSize === "compact" ? "mt-1" : "mt-2"}`}>
						{report.group_by.map((dim) => t(`reports.dimensions.${dim}`)).join(" → ")}
					</p>
					<p className={`text-muted-foreground text-xs ${tableSize === "compact" ? "mt-1" : "mt-2"}`}>
						{t("reports.list.columns.updatedAt")}: {new Date(report.updated_at).toLocaleDateString()}
					</p>
				</button>
			))}
		</div>
	);
}
