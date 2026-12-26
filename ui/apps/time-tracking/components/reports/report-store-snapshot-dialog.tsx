import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "../../../../platform/i18n.ts";
import { Button } from "../../../../ui-core/components/ui/button.tsx";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../../../../ui-core/components/ui/dialog.tsx";
import { Input } from "../../../../ui-core/components/ui/input.tsx";
import { Label } from "../../../../ui-core/components/ui/label.tsx";

export interface ReportStoreSnapshotDialogProps {
	defaultVersionLabel?: string;
	onOpenChange: (open: boolean) => void;
	onSubmit: (input: { as_of_date: string; version_label: string }) => void;
	open: boolean;
	submitting?: boolean;
}

function todayIso(): string {
	return new Date().toISOString().slice(0, 10);
}

export function ReportStoreSnapshotDialog({
	open,
	onOpenChange,
	onSubmit,
	submitting = false,
	defaultVersionLabel = "1.0",
}: ReportStoreSnapshotDialogProps) {
	const { t } = useTranslation("time-tracking");
	const [versionLabel, setVersionLabel] = useState(defaultVersionLabel);
	const [asOfDate, setAsOfDate] = useState(todayIso);

	useEffect(() => {
		if (open) {
			setVersionLabel(defaultVersionLabel);
			setAsOfDate(todayIso());
		}
	}, [open, defaultVersionLabel]);

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="max-w-sm">
				<DialogHeader>
					<DialogTitle>{t("reports.storeSnapshotTitle")}</DialogTitle>
					<DialogDescription>{t("reports.storeSnapshotDescription")}</DialogDescription>
				</DialogHeader>
				<div className="space-y-3">
					<div className="space-y-1.5">
						<Label htmlFor="store-version">{t("reports.versionLabel")}</Label>
						<Input
							id="store-version"
							onChange={(e) => setVersionLabel(e.target.value)}
							placeholder="1.0"
							value={versionLabel}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="store-asof">{t("reports.asOfDate")}</Label>
						<Input id="store-asof" onChange={(e) => setAsOfDate(e.target.value)} type="date" value={asOfDate} />
					</div>
				</div>
				<DialogFooter>
					<Button onClick={() => onOpenChange(false)} type="button" variant="outline">
						{t("reports.cancel")}
					</Button>
					<Button
						disabled={!(versionLabel.trim() && asOfDate) || submitting}
						onClick={() =>
							onSubmit({
								version_label: versionLabel.trim(),
								as_of_date: asOfDate,
							})
						}
						type="button"
					>
						{submitting ? <Loader2 className="size-4 animate-spin" /> : t("reports.storeSnapshot")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
