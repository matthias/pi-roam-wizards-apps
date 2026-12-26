// Values as people read them.

import type { Field, Plain, PlainRow, Words } from "./define.ts";

export type Language = "en" | "de";
/** The language the page is shown in. */
export const pageLanguage = (): Language => (document.documentElement.lang.startsWith("de") ? "de" : "en");
export const say = (text: Words, language: Language): string => text[language];

export function shownValue(
	name: string,
	field: Field,
	row: Readonly<Record<string, Plain>>,
	language: Language,
): string {
	const value = row[name] ?? null;
	if (value === null) return "";
	switch (field.type) {
		case "decimal":
			return decimal(Number(value), field.decimals, language, field.unit);
		case "date":
			return dateText(String(value), language);
		case "choice":
			return field.options[String(value)]?.[language] ?? String(value);
		case "ref":
		case "file":
			return String(row[`${name}_title`] ?? "");
		case "bool":
			return value ? (language === "de" ? "Ja" : "Yes") : language === "de" ? "Nein" : "No";
		case "text":
			return String(value);
	}
}

/** `1.800,00` in German, `1,800.00` in English: the same on every machine, whatever its locale data. */
export function decimal(value: number, decimals: number, language: Language, unit?: "money" | "percent"): string {
	const [whole = "0", places = ""] = Math.abs(value).toFixed(decimals).split(".");
	const grouped = whole.replace(/\B(?=(\d{3})+$)/g, language === "de" ? "." : ",");
	const kept = unit === "money" ? places : places.replace(/0+$/, "");
	const text = `${grouped}${kept === "" ? "" : `${language === "de" ? "," : "."}${kept}`}`;
	return `${value < 0 ? "-" : ""}${text}${unit === "percent" ? " %" : ""}`;
}

export function dateText(date: string, language: Language): string {
	const [year, month, day] = date.split("-");
	return language === "de" ? `${day}.${month}.${year}` : `${day}/${month}/${year}`;
}

/** What a person typed in place of a decimal, as the number it means: `1.800,50` in German. */
export function typedDecimal(text: string, language: Language): string {
	const bare = text.replace(/[\s%€£]|EUR|CHF|GBP/g, "");
	return language === "de" ? bare.replaceAll(".", "").replace(",", ".") : bare.replaceAll(",", "");
}

export const titleOf = (title: string, row: PlainRow | Readonly<Record<string, Plain>>): string =>
	String(row[title] ?? "");
