const REPORT_DATE_OPTS: Intl.DateTimeFormatOptions = {
	day: "numeric",
	month: "short",
	year: "numeric",
};

export function formatReportDate(isoDate: string, locale: string): string {
	try {
		return new Date(`${isoDate}T12:00:00`).toLocaleDateString(locale, REPORT_DATE_OPTS);
	} catch {
		return isoDate;
	}
}

export function formatReportRange(from: string, to: string, locale: string): string {
	try {
		if (from === to) {
			return formatReportDate(from, locale);
		}
		return `${formatReportDate(from, locale)} – ${formatReportDate(to, locale)}`;
	} catch {
		return `${from} – ${to}`;
	}
}
