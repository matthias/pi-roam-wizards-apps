// Tables of other programs as records: which column is which field, what the cells say, and an app's action that brings
// them in. The action's look tries the same out and changes nothing, so a person sees what would come.

import {
	type Action,
	type EntityName,
	type Field,
	folded,
	type Look,
	Refused,
	type Stored,
	type StoredRow,
	type Told,
	type Tx,
	type Words,
	words,
} from "../kit/define.ts";
import { csvOf, parseCsv } from "./csv.ts";

export const LINES_MAX = 5_000;

/** Which column, by its name, is which field. */
export type Columns<Name extends string = string> = Readonly<Record<string, Name>>;

export type ImportField = {
	readonly label: Words;
	/** What columns of it are called, folded and without anything but letters and digits. */
	readonly says: RegExp;
	/** What becomes of a line that names somebody or something that is not here. */
	readonly unknown?: Words;
};

/** What an app takes from a table, for its action and for the page. */
export type TableImport = {
	readonly fields: Readonly<Record<string, Pick<ImportField, "label" | "unknown">>>;
	columnsOf(head: readonly string[]): Columns;
	/** Whether these columns are enough, and what is. */
	ready(columns: Columns): boolean;
	readonly needs: Words;
};

/** The field each column says it holds, each field once; columns that say nothing known are left out. */
export function matched<Name extends string>(
	names: readonly (readonly [Name, RegExp])[],
	head: readonly string[],
): Record<string, Name> {
	const found: Record<string, Name> = {};
	const taken = new Set<Name>();
	for (const name of head) {
		const said = folded(name).replace(/[^a-z0-9]/g, "");
		const field = names.find(([one, says]) => !taken.has(one) && says.test(said))?.[0];
		if (field === undefined) continue;
		taken.add(field);
		found[name] = field;
	}
	return found;
}

export function tableImport(
	fields: Readonly<Record<string, ImportField>>,
	needs: Words,
	ready: (has: ReadonlySet<string>) => boolean,
): TableImport {
	const names = Object.entries(fields).map(([name, { says }]) => [name, says] as const);
	return {
		fields,
		needs,
		columnsOf: (head) => matched(names, head),
		ready: (columns) => ready(new Set(Object.values(columns))),
	};
}

export type Line = { readonly line: number; readonly cells: Readonly<Record<string, string>> };

/** Only the columns that count, as CSV, and which row of `rows` each of its lines is. */
export function onlyColumns(
	[head = [], ...rows]: readonly (readonly string[])[],
	columns: Columns,
): { readonly table: string; readonly at: readonly number[] } {
	const kept = head.flatMap((name, at) => (columns[name] === undefined ? [] : [at]));
	const lines = rows
		.map((row, at) => ({ at: at + 1, cells: kept.map((index) => row[index] ?? "") }))
		.filter(({ cells }) => cells.some((cell) => cell !== ""));
	return {
		table: csvOf([kept.map((at) => head[at]!), ...lines.map(({ cells }) => cells)]),
		at: lines.map(({ at }) => at),
	};
}

/** What the import did or would do. */
export type Outcome = {
	/** New records. */
	made: number;
	/** Records that were there and got what they lacked. */
	filled: number;
	/** Records that were there as they are. */
	there: number;
	/** Lines left out, by their number in the table. */
	readonly left: { readonly line: number; readonly why: Words }[];
	/** Names of each field that stand for nothing here. */
	readonly unknown: Record<string, string[]>;
};

export class Import {
	readonly outcome: Outcome = { made: 0, filled: 0, there: 0, left: [], unknown: {} };
	readonly tx: Tx;
	readonly columns: Columns;
	readonly lines: readonly Line[];
	readonly input: Readonly<Record<string, Stored>>;
	readonly #people: ReadonlyMap<string, string>;

	constructor(tx: Tx, columns: Columns, lines: readonly Line[], input: Readonly<Record<string, Stored>>) {
		this.tx = tx;
		this.columns = columns;
		this.lines = lines;
		this.input = input;
		this.#people = peopleOf(input.people);
	}

	leave({ line }: Line, why: Words): void {
		this.outcome.left.push({ line, why });
	}

	/** Remembers that `name` stands for nothing here. */
	miss(field: string, name: string): void {
		this.outcome.unknown[field] ??= [];
		const names = this.outcome.unknown[field];
		if (!names.includes(name)) names.push(name);
	}

	/** Finds whoever signs in, and contacts, by name or e-mail. */
	async people(): Promise<(name: string) => string | undefined> {
		const { who } = this.tx;
		const signedIn = new Map(this.#people);
		if (who.kind === "person") signedIn.set(folded(who.name), who.id);
		const contact = await this.contacts();
		return (name) => signedIn.get(folded(name.trim())) ?? contact(name);
	}

	/** Finds contacts by name or e-mail. */
	async contacts(): Promise<(name: string) => string | undefined> {
		return byName(await this.tx.all("contacts.contact"), (row) => [
			row.display_name,
			row.legal_name,
			[row.first_name, row.last_name].filter(Boolean).join(" "),
			row.email,
		]);
	}

	/** The days in the column of `field`: `03/04/2026` only where the column's other days say which part is the month. */
	days(field: string): (cell: string | undefined) => string | undefined {
		const pairs = this.lines.flatMap(({ cells }) => {
			const [, first, second] = SLASHED.exec(cells[field] ?? "") ?? [];
			return first === undefined ? [] : [[Number(first), Number(second)] as const];
		});
		const dayFirst = pairs.some(([first]) => first > 12);
		const monthFirst = pairs.some(([, second]) => second > 12);
		return (cell) => dayIn(cell ?? "", dayFirst === monthFirst ? undefined : dayFirst ? "day" : "month");
	}
}

function peopleOf(text: Stored | undefined): ReadonlyMap<string, string> {
	if (text === null || text === undefined) return new Map();
	return new Map(Object.entries(jsonOf("people", text)).map(([name, id]) => [folded(name), String(id)]));
}

function jsonOf(name: string, text: Stored): Record<string, unknown> {
	try {
		const given: unknown = JSON.parse(String(text));
		if (typeof given === "object" && given !== null && !Array.isArray(given)) return given as Record<string, unknown>;
	} catch {
		// Said below.
	}
	throw new Refused(`"${name}" is a JSON object.`);
}

/** Finds the id of the one row called so; two of the same name are none. */
export function byName(
	rows: readonly StoredRow[],
	names: (row: StoredRow) => readonly (Stored | undefined)[],
): (name: string) => string | undefined {
	const found = new Map<string, string | null>();
	for (const row of rows)
		for (const name of new Set(names(row).map((one) => folded(String(one ?? "")).trim())))
			if (name !== "") found.set(name, found.has(name) ? null : row.id);
	return (name) => found.get(folded(name.trim())) ?? undefined;
}

/** Whether a key was there already; each one there stands for one line only. */
export function counted(keys: readonly string[]): (key: string) => boolean {
	const left = new Map<string, number>();
	for (const key of keys) left.set(key, (left.get(key) ?? 0) + 1);
	return (key) => {
		const now = left.get(key) ?? 0;
		if (now > 0) left.set(key, now - 1);
		return now > 0;
	};
}

const TABLE = {
	source: {
		type: "text",
		label: words("Document", "Dokument"),
		about: "The id of a document in the app Setup that is a table.",
	},
	table: {
		type: "text",
		long: true,
		max: 1_000_000,
		label: words("Table", "Tabelle"),
		about: "CSV, its first line the columns' names; in place of a document.",
	},
} as const satisfies Record<string, Field>;

export const PEOPLE = {
	people: {
		type: "text",
		long: true,
		max: 100_000,
		label: words("People", "Personen"),
		about: 'JSON, whom a name means that is no contact: {"Eva":"<id of who signs in>"}.',
	},
} as const satisfies Record<string, Field>;

/** The action `import_table` of an app, and the look that tries it out. */
export function importing({
	entity,
	takes,
	about,
	example,
	input = {},
	run,
}: {
	readonly entity: EntityName;
	readonly takes: TableImport;
	readonly about: string;
	readonly example: string;
	readonly input?: Readonly<Record<string, Field>>;
	run(work: Import): Promise<void>;
}): { readonly action: Action; readonly look: Look } {
	const inputs: Record<string, Field> = {
		...TABLE,
		columns: {
			type: "text",
			long: true,
			label: words("Columns", "Spalten"),
			about: `JSON, which column is which field, when their names don't say: ${example}. Only these are used then. Fields: ${Object.keys(takes.fields).join(", ")}.`,
		},
		...input,
	};
	const work = async (tx: Tx, given: Readonly<Record<string, Stored>>) => {
		const source = given.source ? await tx.get("setup.source", String(given.source)) : undefined;
		const table = given.table ?? source?.text ?? null;
		if (table === null) throw new Refused("Give the table as CSV, or the id of a document in Setup that is one.");
		const [head = [], ...rows] = parseCsv(String(table));
		const columns = given.columns ? columnsGiven(takes, given.columns) : takes.columnsOf(head);
		if (!takes.ready(columns)) throw new Refused(`${takes.needs.en} Say which column is which.`);
		if (rows.length > LINES_MAX) throw new Refused(`At most ${LINES_MAX} lines at once.`);
		const lines = rows.map((row, at): Line => {
			const cells: Record<string, string> = {};
			for (const [index, name] of head.entries()) {
				const field = columns[name];
				if (field !== undefined && row[index]) cells[field] ??= row[index];
			}
			return { line: at + 2, cells };
		});
		const one = new Import(tx, columns, lines, given);
		await run(one);
		return { ...one.outcome, columns, unused: head.filter((name) => name !== "" && columns[name] === undefined) };
	};
	return {
		action: {
			label: words("Import a table", "Tabelle importieren"),
			about: `${about} Answers the counts and which column became which field.`,
			undo: true,
			input: inputs,
			run: async (tx, { input }) => ({ entity, id: "", note: noteOf(await work(tx, input)) }),
		},
		look: {
			about: "What import_table would do with the same input: the counts, the lines it leaves out and why, and names it doesn't find.",
			input: inputs,
			run: async (tx, input): Promise<Told> => work(rehearsed(tx), input),
		},
	};
}

function columnsGiven({ fields }: TableImport, text: Stored): Columns {
	const given = jsonOf("columns", text);
	const names = Object.keys(fields);
	const wrong = Object.values(given).find((field) => !names.includes(String(field)));
	if (wrong !== undefined) throw new Refused(`There is no "${wrong}". A column is one of: ${names.join(", ")}.`);
	return given as Columns;
}

function noteOf({
	made,
	filled,
	there,
	left,
	unknown,
	columns,
	unused,
}: Outcome & { columns: Columns; unused: string[] }) {
	const parts = [`Made ${made}, filled in ${filled}, ${there} were there.`];
	if (left.length > 0)
		parts.push(
			`Left out ${left.length} lines: ${left
				.slice(0, 20)
				.map(({ line, why }) => `${line} (${why.en})`)
				.join(", ")}.`,
		);
	for (const [field, names] of Object.entries(unknown))
		parts.push(`Not found, ${field}: ${names.slice(0, 20).join(", ")}.`);
	parts.push(`Columns: ${JSON.stringify(columns)}. Not used: ${unused.join(", ") || "none"}.`);
	return parts.join(" ");
}

/** `tx` whose writes stay here. `all` gives what was there before them. */
function rehearsed(tx: Tx): Tx {
	const written = new Map<string, StoredRow>();
	const get: Tx["get"] = async (entity, id) => written.get(`${entity} ${id}`) ?? tx.get(entity, id);
	return {
		who: tx.who,
		at: tx.at,
		today: tx.today,
		has: (name) => tx.has(name),
		get,
		only: (entity) => tx.only(entity),
		all: (entity, where) => tx.all(entity, where),
		file: (id) => tx.file(id),
		changed: async (entity, id) => (written.has(`${entity} ${id}`) ? tx.at : tx.changed(entity, id)),
		next: async () => 0,
		log: { ...tx.log, put: () => {} },
		insert: async (entity, values) => {
			const id = `new ${written.size}`;
			written.set(`${entity} ${id}`, { ...values, id });
			return id;
		},
		update: async (entity, id, values) => {
			written.set(`${entity} ${id}`, { ...(await get(entity, id)), ...values, id });
		},
		remove: async () => {},
	};
}

const SLASHED = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\b/;

/** A day from `2027-01-31`, `31.1.2027`, or `31/1/2027` where it is known which part comes first. */
export function dayIn(cell: string, first?: "day" | "month"): string | undefined {
	const [, year, month, day] = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(cell) ?? [];
	if (year !== undefined) return dayFrom(year, month!, day!);
	const [, day2, month2, year2] = /^\s*(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})(?!\d)/.exec(cell) ?? [];
	if (year2 !== undefined) return dayFrom(year2.length === 2 ? `20${year2}` : year2, month2!, day2!);
	const [, one, two, year3] = SLASHED.exec(cell) ?? [];
	if (year3 === undefined || (first === undefined && one !== two)) return undefined;
	return first === "month" ? dayFrom(year3, one!, two!) : dayFrom(year3, two!, one!);
}

function dayFrom(year: string, month: string, day: string): string | undefined {
	const text = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
	const at = new Date(`${text}T00:00:00Z`);
	return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(text) ? text : undefined;
}

/** Hours from `1,5`, `1.5 h`, `1:30`, `01:30:00` or `1h 30m`. */
export function hoursIn(cell: string): number | undefined {
	const text = folded(cell).trim();
	const clock = /^(\d+):([0-5]\d)(?::([0-5]\d))?$/.exec(text);
	const said = /^(?:(\d+)\s*(?:h|std)\.?)?\s*(?:(\d+)\s*(?:m|min)\.?)?$/.exec(text);
	const plain = /^(\d+(?:[.,]\d+)?)\s*(?:h|std\.?|stunden|hours)?$/.exec(text);
	const hours =
		clock !== null
			? Number(clock[1]) + Number(clock[2]) / 60 + Number(clock[3] ?? 0) / 3600
			: plain !== null
				? Number(plain[1]!.replace(",", "."))
				: said !== null && text !== ""
					? Number(said[1] ?? 0) + Number(said[2] ?? 0) / 60
					: undefined;
	return hours === undefined ? undefined : Math.round(hours * 100) / 100;
}

/** A time of the day as `09:30`, from `9:30`, `09:30:00` or `9:30 PM`. */
export function timeIn(cell: string): string | undefined {
	const [, hour, minute, half] = /^\s*(\d{1,2}):([0-5]\d)(?::[0-5]\d)?\s*([ap]m)?\s*$/i.exec(cell) ?? [];
	if (hour === undefined) return undefined;
	const at = half === undefined ? Number(hour) : (Number(hour) % 12) + (half.toLowerCase() === "pm" ? 12 : 0);
	return at > 23 ? undefined : `${String(at).padStart(2, "0")}:${minute}`;
}

/** The choice a cell means, by its id, its label or another word for it. */
export function choiceIn(
	choices: Readonly<Record<string, readonly string[]>>,
): (cell: string | undefined) => string | undefined {
	const said = new Map(
		Object.entries(choices).flatMap(([id, names]) =>
			[id, ...names]
				.map(wordOf)
				.filter(Boolean)
				.map((name) => [name, id] as const),
		),
	);
	return (cell) => said.get(wordOf(cell ?? ""));
}

const wordOf = (text: string) => folded(text).replace(/[^a-z0-9]/g, "");

export const yesIn = choiceIn({
	yes: ["ja", "true", "wahr", "1", "x", "j", "y", "billable", "verrechenbar"],
	no: ["nein", "false", "falsch", "0", "n", "nonbillable", "nichtverrechenbar"],
});
