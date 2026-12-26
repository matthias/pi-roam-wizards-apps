/**
 * Locale-aware day range for the timesheet/calendar toolbar.
 *
 * Intl's `formatRange` collapses the parts both ends share, so a range inside
 * one month reads "10.–16. August 2026" instead of repeating the month and
 * year; it still spells both sides out across a month or year boundary.
 */
export function formatDayRange(first: Date, last: Date, locale: string) {
	const formatter = new Intl.DateTimeFormat(locale, {
		day: "numeric",
		month: "long",
		year: "numeric",
	});

	if (first.getTime() === last.getTime()) {
		return formatter.format(first);
	}

	try {
		return formatter.formatRange(first, last);
	} catch {
		return `${formatter.format(first)} – ${formatter.format(last)}`;
	}
}
