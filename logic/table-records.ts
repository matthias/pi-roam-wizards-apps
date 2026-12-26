// A table an app keeps among its records: its columns and rows are records of their own, a row's cells one JSON value
// by the columns' ids, so a renamed column keeps them.

import {
	type Entity,
	type EntityName,
	type Field,
	Refused,
	type Stored,
	type StoredRow,
	type Told,
	type Tx,
	words,
} from "../kit/define.ts";
import { type Column, cellOf, columnsOf, fits, type Row } from "./tables.ts";

const ROWS_MAX = 5_000;
const TYPES = ["text", "number", "date", "choice", "bool"];
const place: Field = { type: "decimal", decimals: 0, label: words("Position", "Position"), start: 0 };

type Names = {
	readonly table: EntityName;
	readonly column: EntityName;
	readonly row: EntityName;
	/** What columns and rows call their table. */
	readonly field: string;
};

export function tableRecords({ table, column, row, field }: Names) {
	const columnsIn = async (tx: Tx, id: string): Promise<Column[]> => columnsOf(await tx.all(column, { [field]: id }));

	/** Writes rows given by their columns' names: a row with an id keeps the cells left out. */
	async function put(tx: Tx, id: string, rows: readonly Row[]): Promise<string[]> {
		const columns = await columnsIn(tx, id);
		const there = new Map((await tx.all(row, { [field]: id })).map((one) => [one.id, one]));
		let last = [...there.values()].reduce((most, one) => Math.max(most, Number(one.order_index ?? 0)), -1);
		if (there.size + rows.filter((one) => one.id === undefined).length > ROWS_MAX)
			throw new Refused(`A table takes at most ${ROWS_MAX} rows.`);
		const ids: string[] = [];
		for (const { id: of, cells } of rows) {
			const now = of === undefined ? undefined : there.get(of);
			if (of !== undefined && now === undefined) throw new Refused(`There is no row "${of}" in this table.`);
			const next = { ...(now === undefined ? {} : cellsOf(now)) };
			for (const [name, value] of Object.entries(cells)) {
				const known = columns.find((one) => one.name === name || one.id === name);
				if (known === undefined)
					throw new Refused(
						`The table has no column "${name}". It has: ${columns.map((one) => one.name).join(", ")}.`,
					);
				next[known.id] = cellOf(known, value);
			}
			const text = JSON.stringify(next);
			const label = String(
				columns.map((one) => next[one.id]).find((cell) => cell !== null && cell !== undefined) ?? "",
			)
				.replace(/\s+/g, " ")
				.slice(0, 80);
			if (now === undefined)
				ids.push(await tx.insert(row, { [field]: id, label, cells: text, order_index: ++last }));
			else {
				await tx.update(row, now.id, { label, cells: text });
				ids.push(now.id);
			}
		}
		return ids;
	}

	/** Every column has a name of its own, and every cell fits its column; a choice without options takes what is there. */
	async function check(tx: Tx, id: string): Promise<void> {
		const columns = await columnsIn(tx, id);
		const names = new Set<string>();
		for (const { name } of columns) {
			if (names.has(name)) throw new Refused(`There is a column "${name}" already.`);
			if (name === "id") throw new Refused('"id" is what a row is told apart by. Name the column otherwise.');
			names.add(name);
		}
		const rows = (await tx.all(row, { [field]: id })).map((one) => ({ id: one.id, cells: cellsOf(one) }));
		const fitting = await Promise.all(
			columns.map(async (one) => {
				if (one.type !== "choice" || one.options.length > 0) return one;
				const there = rows.map(({ cells }) => cells[one.id]).filter((cell) => typeof cell === "string");
				const options = [...new Set(there)];
				if (options.length > 0) await tx.update(column, one.id, { options: options.join("\n") });
				return { ...one, options };
			}),
		);
		for (const { id: of, cells } of rows) {
			const next = Object.fromEntries(
				Object.entries(cells).map(([key, cell]) => {
					const known = fitting.find((one) => one.id === key);
					return [key, known === undefined ? cell : cellOf(known, cell)];
				}),
			);
			if (JSON.stringify(next) !== JSON.stringify(cells)) await tx.update(row, of, { cells: JSON.stringify(next) });
		}
	}

	/** Gives a table its columns, and its first rows. */
	async function fill(tx: Tx, id: string, columns: readonly object[], rows: readonly Row[]): Promise<void> {
		for (const [at, one] of columns.entries()) {
			const { name, type = "text", unit = null, options } = one as Record<string, unknown>;
			if (typeof name !== "string" || name.trim() === "" || !TYPES.includes(String(type)))
				throw new Refused("A column has a name and a type: text, number, date, choice or bool.");
			await tx.insert(column, {
				[field]: id,
				name: name.trim(),
				type: String(type),
				unit: unit === null ? null : String(unit),
				options: Array.isArray(options) ? options.join("\n") : null,
				order_index: at,
			});
		}
		await put(tx, id, rows);
	}

	/** Takes away all columns and rows. */
	async function empty(tx: Tx, id: string): Promise<void> {
		for (const entity of [row, column])
			for (const one of await tx.all(entity, { [field]: id })) await tx.remove(entity, one.id);
	}

	/** The columns and all rows. */
	async function all(
		tx: Tx,
		id: string,
	): Promise<{ readonly columns: readonly Column[]; readonly rows: readonly Row[] }> {
		const columns = await columnsIn(tx, id);
		return { columns, rows: (await tx.all(row, { [field]: id })).map((one) => named(columns, one)) };
	}

	/** The columns, and the rows that fit; `total` counts all of them. */
	async function read(
		tx: Tx,
		id: string,
		{ search, where, sort, limit }: Readonly<Record<string, Stored>>,
	): Promise<{ readonly columns: Told; readonly rows: Told; readonly total: number }> {
		const { columns, rows } = await all(tx, id);
		const found = fits(columns, rows, {
			search: String(search ?? ""),
			where: (where ?? null) === null ? {} : (record(where) as Record<string, never>),
			sort: String(sort ?? ""),
		});
		return {
			columns: columns.map((one) => ({ ...one })),
			rows: found.slice(0, Number(limit)).map((one) => ({ id: one.id!, cells: one.cells })),
			total: found.length,
		};
	}

	const atTheEnd: NonNullable<Entity["start"]> = async (tx, values) => {
		const beside = await tx.all(column, { [field]: values[field] ?? null });
		return { order_index: beside.reduce((most, one) => Math.max(most, Number(one.order_index ?? 0)), -1) + 1 };
	};
	const entities = {
		column: {
			label: words("column", "Spalte"),
			plural: words("Columns", "Spalten"),
			title: "name",
			columns: ["name", "type", "unit"],
			sort: { field: "order_index" },
			parent: { entity: table, field },
			start: atTheEnd,
			fields: {
				[field]: { type: "ref", to: table, label: words("Table", "Tabelle"), required: true },
				name: { type: "text", max: 80, label: words("Name", "Name"), required: true },
				type: {
					type: "choice",
					options: {
						text: words("Text", "Text"),
						number: words("Number", "Zahl"),
						date: words("Date", "Datum"),
						choice: words("Choice", "Auswahl"),
						bool: words("Yes or no", "Ja oder nein"),
					},
					label: words("Type", "Art"),
					start: "text",
				},
				unit: { type: "text", max: 20, label: words("Unit", "Einheit") },
				options: {
					type: "text",
					long: true,
					label: words("Options", "Auswahl"),
					about: "Of a choice, one per line.",
				},
				order_index: place,
			},
		},
		row: {
			label: words("row", "Zeile"),
			plural: words("Rows", "Zeilen"),
			about: 'Written by the action `put_rows`, read by `look` "table".',
			title: "label",
			columns: ["label", "cells"],
			sort: { field: "order_index" },
			parent: { entity: table, field },
			prompts: [words("Fill the empty cells", "Leere Zellen ausfüllen")],
			fields: {
				[field]: { type: "ref", to: table, label: words("Table", "Tabelle"), required: true },
				label: { type: "text", by: "app", label: words("Row", "Zeile"), about: "It is the first cell." },
				cells: {
					type: "text",
					long: true,
					max: 100_000,
					by: "app",
					label: words("Cells", "Zellen"),
					about: "The action put_rows writes them.",
				},
				order_index: place,
			},
		},
	} as const satisfies Record<string, Entity>;

	return { entities, put, check, fill, empty, all, read };
}

const cellsOf = (row: StoredRow) => JSON.parse(String(row.cells ?? "{}")) as Row["cells"];

/** A row by its columns' names. */
export const named = (columns: readonly Column[], row: StoredRow): Row => {
	const cells = cellsOf(row);
	return { id: row.id, cells: Object.fromEntries(columns.map(({ id, name }) => [name, cells[id] ?? null])) };
};

function json(text: unknown, name: string): unknown {
	try {
		return JSON.parse(String(text));
	} catch {
		throw new Refused(`"${name}" is no JSON.`);
	}
}

/** The objects of a JSON list an input named `name` holds. */
export function parsed(text: unknown, name: string): object[] {
	if (text === null) return [];
	const value = json(text, name);
	if (!Array.isArray(value) || value.some((one) => typeof one !== "object" || one === null))
		throw new Refused(`"${name}" is a JSON list of objects.`);
	return value;
}

function record(text: unknown): object {
	const value = json(text, "where");
	if (typeof value !== "object" || value === null || Array.isArray(value))
		throw new Refused('"where" is a JSON object.');
	return value;
}

/** What writes and reads rows, for an app's actions and looks. */
export const ROWS_INPUT: Field = {
	type: "text",
	long: true,
	max: 1_000_000,
	label: words("Rows", "Zeilen"),
	about: 'JSON by the columns\' names: [{"Size":12}]; with "id":"<row>" the row there is changed',
};
export const COLUMNS_INPUT: Field = {
	type: "text",
	long: true,
	label: words("Columns", "Spalten"),
	about: 'JSON: [{"name":"Size","type":"text|number|date|choice|bool","unit":"m²","options":["S","M"]}]',
};
export const READ_INPUT = {
	search: { type: "text", label: words("Search", "Suche") },
	where: {
		type: "text",
		long: true,
		label: words("Filter", "Filter"),
		about: 'JSON: {"City":"Graz","Price":{"min":10,"max":20}}; dates take min and max too',
	},
	sort: {
		type: "text",
		label: words("Sorted by", "Sortiert nach"),
		about: "A column's name, - before it: down.",
	},
	limit: { type: "decimal", decimals: 0, label: words("At most", "Höchstens"), start: 200 },
} as const satisfies Record<string, Field>;
