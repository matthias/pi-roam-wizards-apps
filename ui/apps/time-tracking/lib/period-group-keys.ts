import { format, parseISO, startOfMonth, startOfQuarter, startOfWeek } from "date-fns";

function isoDay(date: Date): string {
	return format(date, "yyyy-MM-dd");
}

/** Monday of the ISO week containing `dateStr` (`YYYY-MM-DD`). */
export function weekGroupKey(dateStr: string): string {
	return isoDay(startOfWeek(parseISO(dateStr), { weekStartsOn: 1 }));
}

/** First day of the calendar month containing `dateStr`. */
export function monthGroupKey(dateStr: string): string {
	return isoDay(startOfMonth(parseISO(dateStr)));
}

/** First day of the calendar quarter containing `dateStr`. */
export function quarterGroupKey(dateStr: string): string {
	return isoDay(startOfQuarter(parseISO(dateStr)));
}
