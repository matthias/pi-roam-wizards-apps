// A table from a file people bring: an Excel file, a CSV, the cards of an address book. Each becomes CSV, one text for
// all. Reads bytes only, so the server and the pages both use it, each with its own reader of Excel files.

import { csvOf, parseCsv } from "./csv.ts";
import { cardsOf } from "./vcard.ts";

export const TABLE_FILES = ".csv,.tsv,.xlsx,.vcf";

export type ReadExcel = (
	bytes: Uint8Array<ArrayBuffer>,
) => Promise<readonly { readonly data: readonly (readonly unknown[])[] }[]>;

/** The table in the file as CSV; empty for one without any line, `undefined` for a file of another kind. */
export async function tableIn(name: string, bytes: Uint8Array, readExcel: ReadExcel): Promise<string | undefined> {
	switch (/\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase()) {
		case "csv":
		case "tsv":
			return csvOf(parseCsv(lettersOf(bytes)));
		case "vcf":
			return csvOf(cardsOf(lettersOf(bytes)));
		case "xlsx": {
			const sheets = await readExcel(new Uint8Array(bytes));
			// The one with the most rows: others hold notes and lists of choices.
			const [largest] = sheets.map(({ data }) => data).sort((a, b) => b.length - a.length);
			return csvOf((largest ?? []).map((row) => row.map(cellText)));
		}
		default:
			return undefined;
	}
}

/** Excel here still writes CSV in the Windows character set. */
function lettersOf(bytes: Uint8Array): string {
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder("windows-1252").decode(bytes);
	}
}

function cellText(cell: unknown): string {
	if (cell === null || cell === undefined) return "";
	if (!(cell instanceof Date)) return String(cell).trim();
	const [day = "", time = ""] = cell.toISOString().split("T");
	// A time without a day is one of the day Excel counts from.
	return day < "1901" ? time.slice(0, 5) : day;
}
