import { useTranslation } from "../../../../platform/i18n.ts";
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

export interface ReportDeleteSnapshotDialogProps {
	onConfirm: () => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}

export function ReportDeleteSnapshotDialog({ open, onOpenChange, onConfirm }: ReportDeleteSnapshotDialogProps) {
	const { t } = useTranslation("time-tracking");

	return (
		<AlertDialog onOpenChange={onOpenChange} open={open}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{t("reports.deleteSnapshotTitle")}</AlertDialogTitle>
					<AlertDialogDescription>{t("reports.deleteSnapshotDescription")}</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{t("reports.cancel")}</AlertDialogCancel>
					<AlertDialogAction onClick={onConfirm}>{t("reports.delete")}</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
