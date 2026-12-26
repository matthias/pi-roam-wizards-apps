import { language } from "../../../../platform/i18n.ts";
import { cn } from "../../../../ui-core/utils.ts";

export function formatReportHours(hours: number): string {
	return hours.toLocaleString(language(), {
		minimumFractionDigits: 0,
		maximumFractionDigits: 2,
	});
}

export function ReportHours({ className, hours, unit }: { className?: string; hours: number; unit: string }) {
	return (
		<span className={cn("tabular-nums", className)}>
			{formatReportHours(hours)}
			<span className="ml-1 text-muted-foreground text-xs">{unit}</span>
		</span>
	);
}

export function ReportSectionHeading({
	hours,
	label,
	level,
	unit,
}: {
	hours: number;
	label: string;
	level: number;
	unit: string;
}) {
	return (
		<div
			className={cn(
				"flex items-baseline justify-between gap-4",
				level === 0 ? "pt-1 print:pt-0" : "pt-0.5 print:pt-0",
			)}
		>
			<h3 className={cn("min-w-0 truncate", level === 0 ? "font-semibold text-base" : "font-medium text-sm")}>
				{label}
			</h3>
			<ReportHours
				className={cn("shrink-0 text-sm", level === 0 ? "font-semibold" : "font-medium")}
				hours={hours}
				unit={unit}
			/>
		</div>
	);
}

export function ReportSectionSummary({
	hours,
	label,
	summaryLabel,
	unit,
}: {
	hours: number;
	label: string;
	summaryLabel: string;
	unit: string;
}) {
	return (
		<div className="flex items-baseline justify-between gap-4 border-border-soft border-t pt-2">
			<span className="min-w-0 truncate text-muted-foreground text-sm">
				{summaryLabel}
				<span className="text-border"> · </span>
				{label}
			</span>
			<ReportHours className="shrink-0 font-semibold text-sm" hours={hours} unit={unit} />
		</div>
	);
}
