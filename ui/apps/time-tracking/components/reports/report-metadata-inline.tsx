import { useTranslation } from "../../../../platform/i18n.ts";

interface ReportMetadataInlineProps {
	periodLabel: string;
	projectLabels: string[];
}

function MetaCell({ label, value }: { label: string; value: string }) {
	return (
		<div>
			<p className="time-tracking-report-meta-label font-medium text-[10px] text-muted-foreground uppercase leading-none tracking-widest">
				{label}
			</p>
			<p className="time-tracking-report-meta-value mt-1 text-foreground text-sm leading-tight">{value}</p>
		</div>
	);
}

export function ReportMetadataInline({ periodLabel, projectLabels }: ReportMetadataInlineProps) {
	const { t } = useTranslation("time-tracking");
	const empty = t("reports.meta.empty");
	const projectValue = projectLabels.length > 0 ? projectLabels.join(", ") : empty;

	return (
		<div className="time-tracking-report-meta mt-4 flex flex-wrap gap-x-10 gap-y-1.5 border-border border-t pt-2.5">
			<MetaCell label={t("reports.meta.period")} value={periodLabel} />
			<MetaCell label={t("reports.meta.project")} value={projectValue} />
		</div>
	);
}
