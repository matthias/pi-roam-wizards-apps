import { language } from "../../../platform/i18n.ts";

/** Hours to the hundredth, as they are billed. */
export const formatHours = (hours: number): string =>
	`${hours.toLocaleString(language(), { minimumFractionDigits: 1, maximumFractionDigits: 2 })}h`;
