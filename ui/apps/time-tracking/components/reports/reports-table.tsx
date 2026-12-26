import { Trash2 } from "lucide-react";
import { useState } from "react";
import { isEditable } from "../../../../platform/editable.tsx";
import { language, useTranslation } from "../../../../platform/i18n.ts";
import { TableRowActions } from "../../../../ui-core/components/admin/list/table-row-actions.tsx";
import {
	STICKY_HEADER_CLASS,
	TableSelectionCell,
	TableSelectionHeader,
} from "../../../../ui-core/components/admin/list/table-selection-cell.tsx";
import { TableSortableHeader } from "../../../../ui-core/components/admin/list/table-sortable-header.tsx";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "../../../../ui-core/components/ui/alert-dialog.tsx";
import { DropdownMenuItem } from "../../../../ui-core/components/ui/dropdown-menu.tsx";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "../../../../ui-core/components/ui/table.tsx";
import { deleteSavedReports, type SavedTimeReport } from "../../api.ts";
import type { ReportsColumnVisibility, ReportsSortColumn } from "./reports-display-dialog.tsx";

const COLUMN_TO_SORT: Partial<Record<keyof ReportsColumnVisibility, ReportsSortColumn>> = {
	title: "title",
	updatedAt: "updated_at",
	createdAt: "created_at",
};

type TableSize = "compact" | "normal";

const formatDate = (value: string) => new Date(value).toLocaleDateString(language());

function formatGroupBy(report: SavedTimeReport, t: (key: string) => string): string {
	return report.group_by.map((dim) => t(`reports.dimensions.${dim}`)).join(" → ");
}

interface ReportsTableProps {
	columnOrder: (keyof ReportsColumnVisibility)[];
	columnVisibility: ReportsColumnVisibility;
	onDataChange: () => void;
	onRowClick: (report: SavedTimeReport) => void;
	onSelectAll: (checked: boolean | "indeterminate") => void;
	onSelectOne: (id: string, checked: boolean) => void;
	onSortChange: (column: ReportsSortColumn) => void;
	reports: SavedTimeReport[];
	selectedIds: Set<string>;
	sortBy: ReportsSortColumn;
	sortOrder: "asc" | "desc";
	tableSize: TableSize;
}

export function ReportsTable({
	reports,
	columnVisibility,
	columnOrder,
	sortBy,
	sortOrder,
	tableSize,
	selectedIds,
	onSortChange,
	onSelectAll,
	onSelectOne,
	onRowClick,
	onDataChange,
}: ReportsTableProps) {
	const { t } = useTranslation("time-tracking");
	const compact = tableSize === "compact";
	const allSelected = reports.length > 0 && selectedIds.size === reports.length;
	const someSelected = selectedIds.size > 0 && selectedIds.size < reports.length;
	const [deletingId, setDeletingId] = useState<string | null>(null);
	const writes = isEditable("time");

	const labels: Record<keyof ReportsColumnVisibility, string> = {
		title: t("reports.list.columns.title"),
		groupBy: t("reports.list.columns.groupBy"),
		updatedAt: t("reports.list.columns.updatedAt"),
		createdAt: t("reports.list.columns.createdAt"),
	};

	const handleDeleteOne = async (id: string) => {
		try {
			await deleteSavedReports([id]);
			onDataChange();
		} finally {
			setDeletingId(null);
		}
	};

	return (
		<>
			<Table noWrapper>
				<TableHeader className={STICKY_HEADER_CLASS}>
					<TableRow
						className={`group border-b-0 hover:bg-transparent ${compact ? "[&>th]:!py-1.5" : "[&>th]:!py-3"}`}
					>
						<TableSelectionHeader
							aria-label={t("reports.list.selectAll")}
							checked={someSelected && !allSelected ? "indeterminate" : allSelected}
							compact={compact}
							onCheckedChange={onSelectAll}
						/>
						{columnOrder.map((key) => {
							if (!columnVisibility[key]) {
								return null;
							}
							const sortColumn = COLUMN_TO_SORT[key];
							if (sortColumn) {
								return (
									<TableSortableHeader<ReportsSortColumn>
										column={sortColumn}
										compact={compact}
										key={key}
										onSort={onSortChange}
										sortBy={sortBy}
										sortOrder={sortOrder}
									>
										{labels[key]}
									</TableSortableHeader>
								);
							}
							return (
								<TableHead className={compact ? "!py-1.5" : "!py-3"} key={key}>
									{labels[key]}
								</TableHead>
							);
						})}
						<TableCell className={`w-[40px] px-1 ${compact ? "!py-1.5" : ""}`} />
					</TableRow>
				</TableHeader>
				<TableBody>
					{reports.map((report) => (
						<TableRow
							className={`group cursor-pointer ${compact ? "[&>td]:!py-1.5" : "[&>td]:!py-3"}`}
							data-state={selectedIds.has(report.id) ? "selected" : undefined}
							key={report.id}
							onClick={() => onRowClick(report)}
						>
							<TableSelectionCell
								checked={selectedIds.has(report.id)}
								compact={compact}
								hoverReveal
								id={report.id}
								onCheckedChange={onSelectOne}
							/>
							{columnOrder.map((key) => {
								if (!columnVisibility[key]) {
									return null;
								}
								let value = "-";
								if (key === "title") {
									value = report.title;
								} else if (key === "groupBy") {
									value = formatGroupBy(report, t);
								} else if (key === "updatedAt") {
									value = formatDate(report.updated_at);
								} else if (key === "createdAt") {
									value = formatDate(report.created_at);
								}
								return (
									<TableCell className={key === "title" ? "font-medium" : undefined} key={key}>
										{key === "groupBy" ? (
											<span className="text-muted-foreground text-xs">{value}</span>
										) : (
											value
										)}
									</TableCell>
								);
							})}
							{writes ? (
								<TableRowActions compact={compact}>
									<DropdownMenuItem
										className="text-destructive focus:text-destructive"
										onClick={(e) => {
											e.stopPropagation();
											setDeletingId(report.id);
										}}
									>
										<Trash2 className="mr-2 h-4 w-4" />
										{t("reports.delete")}
									</DropdownMenuItem>
								</TableRowActions>
							) : (
								<TableCell />
							)}
						</TableRow>
					))}
				</TableBody>
			</Table>

			<AlertDialog onOpenChange={(open) => !open && setDeletingId(null)} open={deletingId !== null}>
				<AlertDialogContent onClick={(e) => e.stopPropagation()}>
					<AlertDialogHeader>
						<AlertDialogTitle>{t("reports.deleteConfirm")}</AlertDialogTitle>
						<AlertDialogDescription>{t("reports.deleteConfirmDescription")}</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{t("reports.cancel")}</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
							onClick={() => {
								if (deletingId) {
									void handleDeleteOne(deletingId);
								}
							}}
						>
							{t("reports.delete")}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}
