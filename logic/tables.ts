// The organization's own tables: what a cell of each type takes, and which rows a filter leaves.

import { folded, type PlainRow, Refused, type StoredRow } from "../kit/define.ts";

export type Cell = string | number | boolean | null;
export type ColumnType = "text" | "number" | "date" | "choice" | "bool";
export type Column = {
	readonly id: string;
	readonly name: string;
	readonly type: ColumnType;
	readonly unit: string | null;
	readonly options: readonly string[];
};
export type Row = { readonly id?: string; readonly cells: Record<string, Cell> };
type Range = { readonly min?: string | number; readonly max?: string | number };
export type Where = Readonly<Record<string, Cell | readonly Cell[] | Range>>;

export const columnsOf = (rows: readonly (StoredRow | PlainRow)[]): Column[] =>
	rows.map((row) => ({
		id: row.id,
		name: String(row.name),
		type: String(row.type ?? "text") as ColumnType,
		unit: row.unit === null || row.unit === undefined ? null : String(row.unit),
		options: optionsOf(row.options),
	}));

export const optionsOf = (text: unknown): string[] =>
	String(text ?? "")
		.split("\n")
		.map((line) => line.trim())
		.filter(Boolean);

/** Rows as they are given, `id` beside the cells. */
export const rowsOf = (given: readonly unknown[]): Row[] =>
	given.map((one) => {
		const { id, ...cells } = one as Record<string, Cell>;
		return { ...(typeof id === "string" ? { id } : {}), cells };
	});

const REFUSED = (column: Column, wanted: string) => new Refused(`"${column.name}" takes ${wanted}.`);

/** `value` as a cell of `column` keeps it; refused when it doesn't fit, saying what does. */
export function cellOf(column: Column, value: unknown): Cell {
	if (value === null || value === undefined || value === "") return null;
	if (typeof value === "object") throw REFUSED(column, "a plain value");
	switch (column.type) {
		case "text":
			return String(value).slice(0, 20_000);
		case "number": {
			const number = typeof value === "number" ? value : numberOf(String(value));
			if (!Number.isFinite(number)) throw REFUSED(column, "a number");
			return number;
		}
		case "date": {
			const day = dayOf(String(value));
			if (day === undefined) throw REFUSED(column, "a date like 2027-01-31");
			return day;
		}
		case "choice": {
			const option = column.options.find((one) => folded(one) === folded(String(value).trim()));
			if (option === undefined) throw REFUSED(column, `one of: ${column.options.join(", ") || "nothing yet"}`);
			return option;
		}
		case "bool": {
			if (typeof value === "boolean") return value;
			const word = folded(String(value).trim());
			if (["true", "ja", "yes", "1", "x"].includes(word)) return true;
			if (["false", "nein", "no", "0"].includes(word)) return false;
			throw REFUSED(column, "true or false");
		}
	}
}

/** `1.234,5`, `1,234.5` and `1234.5` are the same number: the last mark before one or two groups of digits decides. */
function numberOf(text: string): number {
	const plain = text.replace(/[\s'’€$%]/g, "");
	if (!/^-?[\d.,]+$/.test(plain)) return Number.NaN;
	const comma = plain.lastIndexOf(",");
	const dot = plain.lastIndexOf(".");
	if (comma >= 0 && dot >= 0)
		return Number(comma > dot ? plain.replaceAll(".", "").replace(",", ".") : plain.replaceAll(",", ""));
	return Number(comma >= 0 ? plain.replace(",", ".") : plain);
}

/** A day from `2027-01-31` or `31.1.2027`. */
export function dayOf(text: string): string | undefined {
	const given = text.trim();
	const german = /^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})$/.exec(given);
	const day =
		german === null
			? given.slice(0, 10)
			: `${german[3]}-${german[2]!.padStart(2, "0")}-${german[1]!.padStart(2, "0")}`;
	const at = new Date(`${day}T00:00:00Z`);
	return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === day ? day : undefined;
}

/** The rows that fit, sorted: empty cells last. */
export function fits(
	columns: readonly Column[],
	rows: readonly Row[],
	{ search, where, sort }: { readonly search: string; readonly where: Where; readonly sort: string },
): Row[] {
	const named = (name: string) => {
		const column = columns.find((one) => one.name === name);
		if (column === undefined)
			throw new Refused(`The table has no column "${name}". It has: ${columns.map((one) => one.name).join(", ")}.`);
		return column;
	};
	const words = folded(search).split(/\s+/).filter(Boolean);
	const tests = Object.entries(where).map(([name, wanted]) => {
		const column = named(name);
		const same = (cell: Cell, value: unknown) =>
			typeof cell === "string" ? folded(cell) === folded(String(value)) : cell === cellOf(column, value);
		return ({ cells }: Row) => {
			const cell = cells[name] ?? null;
			if (Array.isArray(wanted)) return wanted.some((value) => same(cell, value));
			if (wanted === null || typeof wanted !== "object") return same(cell, wanted);
			const { min, max } = wanted as Range;
			return (
				cell !== null &&
				(min === undefined || cell >= (cellOf(column, min) ?? "")) &&
				(max === undefined || cell <= (cellOf(column, max) ?? ""))
			);
		};
	});
	const found = rows.filter((row) => {
		if (tests.some((test) => !test(row))) return false;
		if (words.length === 0) return true;
		const text = folded(Object.values(row.cells).join(" "));
		return words.every((word) => text.includes(word));
	});
	if (sort === "") return found;
	const down = sort.startsWith("-");
	const { name } = named(down ? sort.slice(1) : sort);
	return found.sort((a, b) => {
		const [x, y] = [a.cells[name] ?? null, b.cells[name] ?? null];
		if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
		const order = typeof x === "string" && typeof y === "string" ? x.localeCompare(y, "de") : Number(x) - Number(y);
		return down ? -order : order;
	});
}
