import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "../../../../platform/i18n.ts";
import { useMutation, useQuery, useQueryClient } from "../../../../platform/query.ts";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "../../../../ui-core/components/ui/dialog.tsx";
import {
	deleteSavedReportSnapshot,
	getSavedReportSnapshot,
	listSavedReportSnapshots,
	type SavedTimeReportSnapshotListItem,
	updateSavedReportSnapshot,
} from "../../api.ts";
import {
	buildExportTableFromPayload,
	exportReportAsCsv,
	exportReportAsExcel,
	exportReportAsPdf,
} from "../../lib/export-report.ts";
import type { ReportDimensionLabelMaps } from "../../lib/report-dimension-labels.ts";
import { ReportDeleteSnapshotDialog } from "./report-delete-snapshot-dialog.tsx";
import { ReportEditSnapshotDialog } from "./report-edit-snapshot-dialog.tsx";
import { ReportSnapshotListItem } from "./report-snapshot-list-item.tsx";

export interface ReportSnapshotsDialogProps {
	maps?: ReportDimensionLabelMaps;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	reportId: string;
	reportTitle: string;
}

export function ReportSnapshotsDialog({ maps, open, onOpenChange, reportId, reportTitle }: ReportSnapshotsDialogProps) {
	const { t, i18n } = useTranslation("time-tracking");
	const queryClient = useQueryClient();
	const [deletingId, setDeletingId] = useState<string | null>(null);
	const [editing, setEditing] = useState<SavedTimeReportSnapshotListItem | null>(null);
	const [versionLabel, setVersionLabel] = useState("");
	const [asOfDate, setAsOfDate] = useState("");

	const listQuery = useQuery({
		queryKey: ["time-tracking", "report-snapshots", reportId],
		queryFn: ({ signal }) => listSavedReportSnapshots(reportId, signal),
		enabled: open && Boolean(reportId),
	});

	const invalidate = () => {
		void queryClient.invalidateQueries({
			queryKey: ["time-tracking", "report-snapshots", reportId],
		});
	};

	const updateMutation = useMutation({
		mutationFn: () =>
			updateSavedReportSnapshot(editing!.id, {
				version_label: versionLabel.trim(),
				as_of_date: asOfDate,
			}),
		onSuccess: () => {
			toast.success(t("reports.snapshotUpdated"));
			setEditing(null);
			invalidate();
		},
		onError: (error) => {
			toast.error(error instanceof Error ? error.message : t("reports.snapshotUpdateFailed"));
		},
	});

	const deleteMutation = useMutation({
		mutationFn: (snapshotId: string) => deleteSavedReportSnapshot(snapshotId),
		onSuccess: () => {
			toast.success(t("reports.snapshotDeleted"));
			setDeletingId(null);
			invalidate();
		},
		onError: (error) => {
			toast.error(error instanceof Error ? error.message : t("reports.snapshotDeleteFailed"));
		},
	});

	const downloadSnapshot = async (item: SavedTimeReportSnapshotListItem, format: "csv" | "xlsx" | "pdf") => {
		try {
			const full = await getSavedReportSnapshot(item.id);
			const table = buildExportTableFromPayload(full.payload, {
				locale: i18n.language,
				maps,
				t,
			});
			const base = `${reportTitle || "report"}-${item.version_label}`;
			const meta = `${item.version_label} · ${item.as_of_date}`;
			if (format === "csv") {
				exportReportAsCsv(table, base);
			} else if (format === "xlsx") {
				await exportReportAsExcel(table, base);
			} else {
				exportReportAsPdf(table, reportTitle || t("reports.untitled"), meta);
			}
		} catch (error) {
			toast.error(error instanceof Error ? error.message : t("reports.exportFailed"));
		}
	};

	const rows = listQuery.data?.data ?? [];

	return (
		<>
			<Dialog onOpenChange={onOpenChange} open={open}>
				<DialogContent className="max-w-lg">
					<DialogHeader>
						<DialogTitle>{t("reports.snapshotsTitle")}</DialogTitle>
						<DialogDescription>{t("reports.snapshotsDescription")}</DialogDescription>
					</DialogHeader>

					{listQuery.isLoading ? (
						<div className="wizards-late flex justify-center py-8">
							<Loader2 className="size-5 animate-spin text-muted-foreground" />
						</div>
					) : rows.length === 0 ? (
						<p className="py-6 text-center text-muted-foreground text-sm">{t("reports.snapshotsEmpty")}</p>
					) : (
						<ul className="max-h-[50vh] space-y-2 overflow-y-auto">
							{rows.map((item) => (
								<ReportSnapshotListItem
									item={item}
									key={item.id}
									onDelete={() => setDeletingId(item.id)}
									onDownload={(format) => void downloadSnapshot(item, format)}
									onEdit={() => {
										setEditing(item);
										setVersionLabel(item.version_label);
										setAsOfDate(item.as_of_date);
									}}
								/>
							))}
						</ul>
					)}
				</DialogContent>
			</Dialog>

			<ReportEditSnapshotDialog
				asOfDate={asOfDate}
				onAsOfDateChange={setAsOfDate}
				onOpenChange={(next) => {
					if (!next) {
						setEditing(null);
					}
				}}
				onSubmit={() => updateMutation.mutate()}
				onVersionLabelChange={setVersionLabel}
				open={editing != null}
				submitting={updateMutation.isPending}
				versionLabel={versionLabel}
			/>

			<ReportDeleteSnapshotDialog
				onConfirm={() => {
					if (deletingId) {
						deleteMutation.mutate(deletingId);
					}
				}}
				onOpenChange={(next) => {
					if (!next) {
						setDeletingId(null);
					}
				}}
				open={deletingId != null}
			/>
		</>
	);
}
