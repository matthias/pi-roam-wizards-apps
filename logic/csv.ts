// Tables from and to CSV, as spreadsheets write it here: `;` or `,` or tabs, quotes around cells that hold them.

import { type Cell, type Column, type ColumnType, cellOf, dayOf } from "./tables.ts";

export function parseCsv(text: string): string[][] {
	const plain = text.replace(/^\uFEFF/, "");
	const first = plain.split("\n", 1)[0] ?? "";
	const mark = [";", "\t", ","].reduce((best, one) =>
		first.split(one).length > first.split(best).length ? one : best,
	);
	const rows: string[][] = [[]];
	let cell = "";
	let quoted = false;
	for (let at = 0; at < plain.length; at++) {
		const sign = plain[at]!;
		if (quoted) {
			if (sign !== '"') cell += sign;
			else if (plain[at + 1] === '"') {
				cell += '"';
				at++;
			} else quoted = false;
		} else if (sign === '"' && cell === "") quoted = true;
		else if (sign === mark) {
			rows.at(-1)!.push(cell);
			cell = "";
		} else if (sign === "\n") {
			rows.at(-1)!.push(cell);
			cell = "";
			rows.push([]);
		} else if (sign !== "\r") cell += sign;
	}
	rows.at(-1)!.push(cell);
	return rows.map((row) => row.map((one) => one.trim())).filter((row) => row.some((one) => one !== ""));
}

/** Columns and rows of a CSV whose first line names the columns, each column of the type all its cells fit. */
export function tableOf(text: string): {
	columns: { name: string; type: ColumnType }[];
	rows: Record<string, string>[];
} {
	const [head = [], ...lines] = parseCsv(text);
	const names: string[] = [];
	for (const [at, given] of head.entries()) {
		const name = given === "" || given === "id" ? `${given === "" ? "Spalte" : "ID"} ${at + 1}` : given.slice(0, 80);
		names.push(names.includes(name) ? `${name} ${at + 1}` : name);
	}
	const columns = names.map((name, at) => {
		const cells = lines.map((line) => line[at] ?? "").filter((cell) => cell !== "");
		return { name, type: typeOf(cells) };
	});
	return { columns, rows: lines.map((line) => Object.fromEntries(names.map((name, at) => [name, line[at] ?? ""]))) };
}

function typeOf(cells: readonly string[]): ColumnType {
	if (cells.length === 0) return "text";
	if (cells.every((cell) => dayOf(cell) !== undefined && /^\d{1,4}[-.]/.test(cell))) return "date";
	// A leading zero is part of a number that is a name: a postcode, a telephone.
	const number = { id: "", name: "", type: "number", unit: null, options: [] } as const;
	const counts = cells.every((cell) => {
		if (/^[+0]\d/.test(cell)) return false;
		try {
			return typeof cellOf(number, cell) === "number";
		} catch {
			return false;
		}
	});
	return counts ? "number" : "text";
}

export function toCsv(columns: readonly Column[], rows: readonly { readonly cells: Record<string, Cell> }[]): string {
	const text = (value: Cell | undefined) => (value === null || value === undefined ? "" : String(value));
	return csvOf(
		[columns.map(({ name }) => name), ...rows.map(({ cells }) => columns.map(({ name }) => text(cells[name])))],
		"\r\n",
	);
}

export function csvOf(lines: readonly (readonly string[])[], end = "\n"): string {
	const quote = (text: string) => (/[;"\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
	return lines.map((line) => line.map(quote).join(";")).join(end);
}
