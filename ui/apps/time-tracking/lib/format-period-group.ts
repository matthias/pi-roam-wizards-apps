import type { ReportGroupBy } from "../api.ts";

/** Locale-aware labels for day / week / month / quarter report groups. */

export function formatDayGroupLabel(isoDate: string, locale: string): string {
	try {
		return new Date(`${isoDate}T12:00:00`).toLocaleDateString(locale, {
			day: "numeric",
			month: "short",
			year: "numeric",
		});
	} catch {
		return isoDate;
	}
}

export function formatMonthGroupLabel(isoDate: string, locale: string): string {
	try {
		return new Date(`${isoDate}T12:00:00`).toLocaleDateString(locale, {
			month: "long",
			year: "numeric",
		});
	} catch {
		return isoDate;
	}
}

export function quarterNumberFromIso(isoDate: string): number {
	const month = new Date(`${isoDate}T12:00:00`).getMonth();
	return Math.floor(month / 3) + 1;
}

export function yearFromIso(isoDate: string): number {
	return new Date(`${isoDate}T12:00:00`).getFullYear();
}

export function formatReportDimensionLabel(
	dimension: ReportGroupBy,
	raw: string | null,
	unresolved: string,
	locale: string,
	t: (key: string, options?: Record<string, unknown>) => string,
): string {
	if (!raw) {
		return unresolved;
	}
	switch (dimension) {
		case "day":
		case "week":
			return formatDayGroupLabel(raw, locale);
		case "month":
			return formatMonthGroupLabel(raw, locale);
		case "quarter":
			return t("reports.quarterValue", {
				quarter: quarterNumberFromIso(raw),
				year: yearFromIso(raw),
			});
		default:
			return raw;
	}
}
