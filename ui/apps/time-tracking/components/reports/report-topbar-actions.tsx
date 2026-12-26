import {
	Camera,
	Download,
	FileDown,
	FileSpreadsheet,
	FileText,
	History,
	MoreVertical,
	PanelRightClose,
	PanelRightOpen,
	Save,
	Settings,
} from "lucide-react";
import { useTranslation } from "../../../../platform/i18n.ts";
import { useDocSidebar } from "../../../../ui-core/components/layout/doc-sidebar/doc-sidebar-store.ts";
import {
	TopbarActionLabel,
	topbarIconButtonClassName,
} from "../../../../ui-core/components/layout/shell/topbar-action-label.tsx";
import { Button } from "../../../../ui-core/components/ui/button.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "../../../../ui-core/components/ui/dropdown-menu.tsx";
import type { ReportExportTable } from "../../lib/export-report.ts";
import {
	exportReportAsCsv,
	exportReportAsExcel,
	exportReportAsPdf,
	exportReportSheetAsPdf,
} from "../../lib/export-report.ts";

export interface ReportTopbarActionsProps {
	canSnapshot?: boolean;
	exportBaseName?: string;
	exportMeta?: string;
	exportTable?: ReportExportTable;
	exportTitle?: string;
	onOpenSnapshots?: () => void;
	onSave: () => void;
	onStoreSnapshot?: () => void;
	saving?: boolean;
	/** Doc-sidebar key for the report settings panel. */
	settingsStorageKey: string;
}

function ReportDownloadMenuItems({
	exportBaseName,
	exportMeta,
	exportTable,
	exportTitle,
	hasRows,
}: {
	exportBaseName: string;
	exportMeta?: string;
	exportTable?: ReportExportTable;
	exportTitle: string;
	hasRows: boolean;
}) {
	const { t } = useTranslation("time-tracking");

	return (
		<>
			<DropdownMenuItem
				disabled={!hasRows}
				onClick={() => {
					if (exportTable) {
						exportReportAsCsv(exportTable, exportBaseName);
					}
				}}
			>
				<FileText className="mr-2 size-4" />
				{t("reports.exportCsv")}
			</DropdownMenuItem>
			<DropdownMenuItem
				disabled={!hasRows}
				onClick={() => {
					if (exportTable) {
						void exportReportAsExcel(exportTable, exportBaseName);
					}
				}}
			>
				<FileSpreadsheet className="mr-2 size-4" />
				{t("reports.exportXlsx")}
			</DropdownMenuItem>
			<DropdownMenuItem
				disabled={!hasRows}
				onClick={() => {
					try {
						exportReportSheetAsPdf(exportTitle);
					} catch {
						if (exportTable) {
							exportReportAsPdf(exportTable, exportTitle, exportMeta);
						}
					}
				}}
			>
				<FileDown className="mr-2 size-4" />
				{t("reports.exportPdf")}
			</DropdownMenuItem>
		</>
	);
}

export function ReportTopbarActions({
	onSave,
	saving = false,
	settingsStorageKey,
}: Pick<ReportTopbarActionsProps, "onSave" | "saving" | "settingsStorageKey">) {
	const { t } = useTranslation("time-tracking");
	const settingsSidebar = useDocSidebar(settingsStorageKey);
	const SettingsToggleIcon = settingsSidebar.open ? PanelRightClose : PanelRightOpen;

	return (
		<div className="flex items-center gap-2 print:hidden">
			<Button className={topbarIconButtonClassName} disabled={saving} onClick={onSave} size="sm" type="button">
				<Save className="size-3.5" />
				<TopbarActionLabel>{t("reports.save")}</TopbarActionLabel>
			</Button>

			<Button
				aria-expanded={settingsSidebar.open}
				aria-label={t("reports.toggleSetup")}
				className={topbarIconButtonClassName}
				onClick={settingsSidebar.toggle}
				size="sm"
				type="button"
				variant="outline"
			>
				<SettingsToggleIcon className="size-3.5" />
				<TopbarActionLabel>{t("reports.setupLabel")}</TopbarActionLabel>
			</Button>
		</div>
	);
}

/** What else can be done with a report: items of the title row's menu. */
export function ReportMoreItems({
	canSnapshot = false,
	onStoreSnapshot,
	onOpenSnapshots,
	exportTable,
	exportBaseName = "report",
	exportTitle = "Report",
	exportMeta,
}: Omit<ReportTopbarActionsProps, "onSave" | "saving" | "settingsStorageKey">) {
	const { t } = useTranslation("time-tracking");
	return (
		<>
			<DropdownMenuSub>
				<DropdownMenuSubTrigger>
					<Download className="mr-2 size-4" />
					{t("reports.download")}
				</DropdownMenuSubTrigger>
				<DropdownMenuSubContent>
					<ReportDownloadMenuItems
						exportBaseName={exportBaseName}
						exportMeta={exportMeta}
						exportTable={exportTable}
						exportTitle={exportTitle}
						hasRows={(exportTable?.rows.length ?? 0) > 0}
					/>
				</DropdownMenuSubContent>
			</DropdownMenuSub>
			<DropdownMenuItem disabled={!canSnapshot} onClick={onOpenSnapshots}>
				<History className="mr-2 size-4" />
				{t("reports.snapshots")}
			</DropdownMenuItem>
			<DropdownMenuItem disabled={!(canSnapshot && onStoreSnapshot)} onClick={onStoreSnapshot}>
				<Camera className="mr-2 size-4" />
				{t("reports.storeSnapshot")}
			</DropdownMenuItem>
		</>
	);
}
