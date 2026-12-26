import { Loader2 } from "lucide-react";
import { useTranslation } from "../../../../platform/i18n.ts";
import { Button } from "../../../../ui-core/components/ui/button.tsx";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../../../../ui-core/components/ui/dialog.tsx";
import { Input } from "../../../../ui-core/components/ui/input.tsx";
import { Label } from "../../../../ui-core/components/ui/label.tsx";

export interface ReportEditSnapshotDialogProps {
	asOfDate: string;
	onAsOfDateChange: (value: string) => void;
	onOpenChange: (open: boolean) => void;
	onSubmit: () => void;
	onVersionLabelChange: (value: string) => void;
	open: boolean;
	submitting?: boolean;
	versionLabel: string;
}

export function ReportEditSnapshotDialog({
	open,
	onOpenChange,
	versionLabel,
	onVersionLabelChange,
	asOfDate,
	onAsOfDateChange,
	onSubmit,
	submitting = false,
}: ReportEditSnapshotDialogProps) {
	const { t } = useTranslation("time-tracking");

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="max-w-sm">
				<DialogHeader>
					<DialogTitle>{t("reports.editSnapshot")}</DialogTitle>
				</DialogHeader>
				<div className="space-y-3">
					<div className="space-y-1.5">
						<Label htmlFor="snapshot-version">{t("reports.versionLabel")}</Label>
						<Input
							id="snapshot-version"
							onChange={(e) => onVersionLabelChange(e.target.value)}
							value={versionLabel}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="snapshot-asof">{t("reports.asOfDate")}</Label>
						<Input
							id="snapshot-asof"
							onChange={(e) => onAsOfDateChange(e.target.value)}
							type="date"
							value={asOfDate}
						/>
					</div>
				</div>
				<DialogFooter>
					<Button onClick={() => onOpenChange(false)} type="button" variant="outline">
						{t("reports.cancel")}
					</Button>
					<Button disabled={!(versionLabel.trim() && asOfDate) || submitting} onClick={onSubmit} type="button">
						{submitting ? <Loader2 className="size-4 animate-spin" /> : t("reports.save")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
