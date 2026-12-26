// What the organization knows: pages in folders, documents, questions with their answers, and categories across the pages.

import {
	type App,
	type Entity,
	type EntityName,
	type Field,
	Refused,
	type Stored,
	type StoredRow,
	type Tx,
	words,
} from "../../kit/define.ts";
import { found, type Text } from "../../logic/search.ts";
import { COLUMNS_INPUT, parsed, READ_INPUT, ROWS_INPUT } from "../../logic/table-records.ts";
import { type ColumnType, cellOf, optionsOf, rowsOf, type Where } from "../../logic/tables.ts";
import { PAGE, putThing, type ReadFile, tables, thingsOf } from "./items.ts";
import { removePage, SOURCE, source, sourceActions } from "./sources.ts";

const MARK = "knowledge.mark";
const place: Field = { type: "decimal", decimals: 0, label: words("Position", "Position"), start: 0 };

/** A new record goes to the end of those beside it. */
const atTheEnd =
	(entity: EntityName, beside?: string): NonNullable<Entity["start"]> =>
	async (tx, values) => {
		if (typeof values.order_index === "number") return { order_index: values.order_index };
		const rows = await tx.all(entity, beside === undefined ? {} : { [beside]: values[beside] ?? null });
		return { order_index: Math.max(-1, ...rows.map((row) => Number(row.order_index ?? 0))) + 1 };
	};

/** A page's folders, the outermost first. */
function above(page: StoredRow, pages: ReadonlyMap<string, StoredRow>): StoredRow[] {
	const path: StoredRow[] = [];
	for (let at = pages.get(String(page.parent_id ?? "")); at !== undefined && path.length < 50; ) {
		path.unshift(at);
		at = pages.get(String(at.parent_id ?? ""));
	}
	return path;
}

type Marks = ReadonlyMap<string, Readonly<Record<string, string[]>>>;

/** What each page has of each category, by the category's name. */
async function marksOf(tx: Tx): Promise<Marks> {
	const names = new Map((await tx.all("knowledge.category")).map((row) => [row.id, String(row.name)]));
	const marks = new Map<string, Record<string, string[]>>();
	for (const mark of await tx.all(MARK)) {
		const name = names.get(String(mark.category_id));
		if (name === undefined) continue;
		const of = marks.get(String(mark.page_id)) ?? {};
		of[name] = [...(of[name] ?? []), String(mark.value)];
		marks.set(String(mark.page_id), of);
	}
	return marks;
}

/** The test a filter on categories makes: every one of them, any value of a list, a range from `min` to `max`. */
async function filterOf(tx: Tx, text: Stored | undefined): Promise<(page: string, marks: Marks) => boolean> {
	if (text === null || text === undefined) return () => true;
	let where: Where;
	try {
		where = JSON.parse(String(text)) as Where;
	} catch {
		throw new Refused('"where" is no JSON.');
	}
	const categories = await tx.all("knowledge.category");
	const tests = Object.entries(where).map(([name, wanted]) => {
		const category = categories.find((row) => row.name === name);
		if (category === undefined)
			throw new Refused(
				`There is no category "${name}". There are: ${categories.map((row) => row.name).join(", ") || "none"}.`,
			);
		const plainOf = (value: unknown) => {
			const cell = cellOf(columnOf(category), value);
			return category.type === "number" ? Number(cell) : String(cell);
		};
		return (values: readonly string[]) =>
			values.some((value) => {
				const has = plainOf(value);
				if (Array.isArray(wanted)) return wanted.some((one) => plainOf(one) === has);
				if (wanted === null || typeof wanted !== "object") return plainOf(wanted) === has;
				const { min, max } = wanted as { readonly min?: unknown; readonly max?: unknown };
				return (min === undefined || has >= plainOf(min)) && (max === undefined || has <= plainOf(max));
			});
	});
	const names = Object.keys(where);
	return (page, marks) => tests.every((test, at) => test(marks.get(page)?.[names[at]!] ?? []));
}

const columnOf = (category: StoredRow) => ({
	id: category.id,
	name: String(category.name),
	type: String(category.type ?? "choice") as ColumnType,
	unit: null,
	options: optionsOf(category.options),
});

/** A table's words, a paragraph per row. */
async function wordsOfTable(tx: Tx, page: StoredRow): Promise<string> {
	const { columns, rows } = await tables.all(tx, page.id);
	return rows
		.map(({ cells }) =>
			columns
				.filter(({ name }) => (cells[name] ?? null) !== null)
				.map(({ name, unit }) => `${name}: ${cells[name]}${unit ? ` ${unit}` : ""}`)
				.join(", "),
		)
		.join("\n\n");
}

const plainText = (text: unknown) =>
	String(text ?? "")
		.replace(/```[\s\S]*?```/g, " ")
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/^[#>\s|*-]+/gm, "")
		.replace(/[*_`|]/g, "")
		.replace(/\s+/g, " ")
		.trim();

export const knowledgeApp: App = {
	name: "knowledge",
	label: words("Knowledge", "Wissen"),
	intro: words(
		"What your organization knows: pages, documents and frequent questions. Agents look things up here.",
		"Was deine Organisation weiß: Seiten, Dokumente und häufige Fragen. Agenten schlagen hier nach.",
	),
	about: "What the organization knows, to look things up in: pages in folders, documents people dropped in, tables, websites and folders that keep themselves up to date, frequent questions. Look here before you answer something about the organization from memory, and name the page you took it from.",
	mention: "page",
	entities: {
		page: {
			label: words("page", "Seite"),
			plural: words("Pages", "Seiten"),
			about: 'Markdown. A page without text is a folder; pages stand in pages. One of the kind "table" has columns and rows instead of a text (`make_table`, `put_rows`, `look` "table"). `look` "contents" lists them all, "search" finds passages.',
			title: "title",
			columns: ["title", "parent_id"],
			sort: { field: "order_index" },
			start: async (tx, values) => atTheEnd(PAGE, "parent_id")(tx, values),
			settle: async (tx, id) => {
				const page = await tx.get(PAGE, id);
				if (page?.parent_id && (await tx.get(PAGE, String(page.parent_id)))?.kind === "table")
					throw new Refused("A table holds rows, no pages.");
				const seen = new Set([id]);
				for (let at = page?.parent_id; typeof at === "string"; at = (await tx.get(PAGE, at))?.parent_id) {
					if (seen.has(at)) throw new Refused("A page can't stand inside itself.");
					seen.add(at);
				}
				if (page?.kind === "table") await tables.check(tx, id);
			},
			locked: ({ source_id }) =>
				source_id
					? "This page comes from a source and is changed there. The action take_over makes it your own."
					: undefined,
			prompts: [
				words("Shorten this", "Kürzer fassen"),
				words("Check whether it is still right", "Prüfen, ob es noch stimmt"),
				words("Say what is missing", "Sagen, was fehlt"),
			],
			fields: {
				title: { type: "text", max: 300, label: words("Title", "Titel"), required: true },
				text: { type: "text", long: true, max: 900_000, label: words("Text", "Text") },
				parent_id: { type: "ref", to: PAGE, label: words("In", "In") },
				original: { type: "file", label: words("Original", "Original") },
				order_index: place,
				kind: {
					type: "choice",
					options: { page: words("Page", "Seite"), table: words("Table", "Tabelle") },
					label: words("Kind", "Art"),
					by: "app",
					start: "page",
					about: "The action make_table makes a table.",
				},
				source_id: { type: "ref", to: SOURCE, releases: true, by: "app", label: words("From", "Aus") },
				address: { type: "text", max: 2_000, by: "app", label: words("Address there", "Adresse dort") },
				state: { type: "text", by: "app", hidden: true, label: words("State there", "Stand dort") },
			},
		},
		...tables.entities,
		source,
		category: {
			label: words("category", "Kategorie"),
			plural: words("Categories", "Kategorien"),
			about: 'A property pages have: a client, a date, a kind of document. `look` "search" filters by it.',
			title: "name",
			columns: ["name", "type", "unit"],
			sort: { field: "order_index" },
			start: atTheEnd("knowledge.category"),
			settle: async (tx, id) => {
				const category = await tx.get("knowledge.category", id);
				if (category === undefined) return;
				if ((await tx.all("knowledge.category", { name: category.name! })).length > 1)
					throw new Refused(`There is a category "${category.name}" already.`);
			},
			fields: {
				name: { type: "text", max: 80, label: words("Name", "Name"), required: true },
				type: {
					type: "choice",
					options: {
						choice: words("Choice", "Auswahl"),
						text: words("Text", "Text"),
						number: words("Number", "Zahl"),
						date: words("Date", "Datum"),
						bool: words("Yes or no", "Ja oder nein"),
					},
					label: words("Type", "Art"),
					start: "choice",
				},
				unit: { type: "text", max: 20, label: words("Unit", "Einheit") },
				options: { type: "text", long: true, label: words("Values", "Werte"), about: "Of a choice, one per line." },
				order_index: place,
			},
		},
		mark: {
			label: words("category of a page", "Kategorie einer Seite"),
			plural: words("Categories of pages", "Kategorien von Seiten"),
			about: "Set by the action `mark`.",
			title: "value",
			columns: ["category_id", "value"],
			sort: { field: "value" },
			parent: { entity: PAGE, field: "page_id" },
			fields: {
				page_id: { type: "ref", to: PAGE, label: words("Page", "Seite"), required: true },
				category_id: {
					type: "ref",
					to: "knowledge.category",
					label: words("Category", "Kategorie"),
					required: true,
				},
				value: { type: "text", label: words("Value", "Wert"), by: "app" },
			},
		},
		question: {
			label: words("question", "Frage"),
			plural: words("Questions", "Fragen"),
			about: "A frequent question and its answer.",
			title: "question",
			columns: ["question", "answer"],
			sort: { field: "order_index" },
			start: atTheEnd("knowledge.question"),
			prompts: [words("Write the answer from Knowledge", "Antwort aus dem Wissen schreiben")],
			fields: {
				question: { type: "text", label: words("Question", "Frage"), required: true },
				answer: { type: "text", long: true, label: words("Answer", "Antwort") },
				order_index: place,
			},
		},
	},
	actions: {
		make_table: {
			label: words("Make a table", "Tabelle anlegen"),
			about: "Makes a table with its columns and first rows, standing in a page or at the top.",
			undo: true,
			input: {
				title: { type: "text", max: 300, label: words("Title", "Titel"), required: true },
				parent: { type: "ref", to: PAGE, label: words("In", "In") },
				columns: { ...COLUMNS_INPUT, required: true },
				rows: ROWS_INPUT,
			},
			run: async (tx, { input }) => {
				const id = await tx.insert(PAGE, { title: input.title!, parent_id: input.parent ?? null, kind: "table" });
				await tables.fill(tx, id, parsed(input.columns, "columns"), rowsOf(parsed(input.rows, "rows")));
				return { entity: PAGE, id };
			},
		},
		put_rows: {
			label: words("Write rows", "Zeilen schreiben"),
			about: "Adds rows to a table, and changes the cells given of rows with an id.",
			on: "page",
			undo: true,
			input: { rows: { ...ROWS_INPUT, required: true } },
			run: async (tx, { id, input }) => {
				const page = (await tx.get(PAGE, id))!;
				if (page.kind !== "table") throw new Refused(`"${page.title}" is no table.`);
				if (page.source_id)
					throw new Refused("This table comes from a source. The action take_over makes it your own.");
				const ids = await tables.put(tx, id, rowsOf(parsed(input.rows, "rows")));
				return { entity: PAGE, id, note: `rows: ${ids.join(", ")}` };
			},
		},
		add_files: {
			label: words("Add files", "Dateien hinzufügen"),
			about: "Makes a page, a table or a file of each kept file, and a folder for each folder in their paths.",
			undo: true,
			input: {
				files: {
					type: "text",
					long: true,
					max: 1_000_000,
					label: words("Files", "Dateien"),
					required: true,
					about: 'JSON: [{"path":"Manual/Setup.pdf","file":"<id of a kept file>"}]',
				},
				parent: { type: "ref", to: PAGE, label: words("In", "In") },
			},
			run: async (tx, { input, fetched }) => {
				const top = input.parent ?? null;
				const ids = new Map<string, string>();
				let last = top;
				for (const thing of thingsOf((fetched ?? []) as ReadFile[])) {
					const parent = thing.parent === null ? top : ids.get(thing.parent)!;
					const isFolder = thing.address.endsWith("/");
					// A folder there already takes what a second upload brings.
					const there = isFolder
						? (
								await tx.all(PAGE, { parent_id: parent === null ? null : String(parent), title: thing.title })
							).find(({ source_id, kind }) => !source_id && kind !== "table")
						: undefined;
					if (there !== undefined && thing.text !== undefined && !there.text)
						await tx.update(PAGE, there.id, { text: thing.text });
					last = there?.id ?? (await putThing(tx, thing, { parent: parent === null ? null : String(parent) }));
					ids.set(thing.address, last);
				}
				if (last === null) throw new Refused("There are no files.");
				return { entity: PAGE, id: String(last) };
			},
		},
		...sourceActions,
		remove_page: {
			label: words("Delete with everything in it", "Mit allem darin löschen"),
			about: "Deletes a page and every page inside it.",
			on: "page",
			undo: true,
			run: async (tx, { id }) => {
				await removePage(tx, id);
				return { entity: PAGE, id };
			},
		},
		mark: {
			label: words("Set a category", "Kategorie setzen"),
			about: "Sets what a page has of a category, in place of what it had. A choice's new value is added to its values.",
			on: "page",
			undo: true,
			input: {
				category: { type: "text", label: words("Category", "Kategorie"), required: true, about: "Its name." },
				values: {
					type: "text",
					long: true,
					label: words("Values", "Werte"),
					about: "One per line, several only for a choice. Empty: none.",
				},
			},
			run: async (tx, { id, input }) => {
				const [category] = await tx.all("knowledge.category", { name: input.category! });
				if (category === undefined)
					throw new Refused(
						`There is no category "${input.category}". There are: ${(await tx.all("knowledge.category")).map((row) => row.name).join(", ") || "none"}.`,
					);
				const values = optionsOf(input.values);
				if (category.type !== "choice" && values.length > 1)
					throw new Refused(`"${category.name}" has one value per page.`);
				if (category.type === "choice") {
					const known = optionsOf(category.options);
					const added = values.filter((value) => !known.includes(value));
					if (added.length > 0)
						await tx.update("knowledge.category", category.id, { options: [...known, ...added].join("\n") });
				}
				for (const mark of await tx.all(MARK, { page_id: id, category_id: category.id }))
					await tx.remove(MARK, mark.id);
				for (const value of new Set(values)) {
					const cell = category.type === "choice" ? value : cellOf(columnOf(category), value);
					await tx.insert(MARK, { page_id: id, category_id: category.id, value: String(cell) });
				}
				return { entity: PAGE, id };
			},
		},
		remove_category: {
			label: words("Delete the category", "Kategorie löschen"),
			about: "Deletes a category and what pages have of it. The pages stay.",
			on: "category",
			undo: true,
			run: async (tx, { id }) => {
				for (const mark of await tx.all(MARK, { category_id: id })) await tx.remove(MARK, mark.id);
				await tx.remove("knowledge.category", id);
				return { entity: "knowledge.category", id };
			},
		},
	},
	looks: {
		contents: {
			about: "Every page and table with the page it stands in, its categories, the source it comes from and how its text begins.",
			input: {},
			run: async (tx) => {
				const marks = await marksOf(tx);
				const pages = await tx.all(PAGE);
				const files = await Promise.all(
					pages.map((page) => (typeof page.original === "string" ? tx.file(page.original) : undefined)),
				);
				const changed = await Promise.all(pages.map(({ id }) => tx.changed(PAGE, id)));
				return pages.map((page, at) => {
					const title = String(page.title);
					const plain = plainText(String(page.text ?? "").slice(0, 2_000));
					// Many texts start with their title again.
					const text = plain.startsWith(title) ? plain.slice(title.length).trim() : plain;
					return {
						id: page.id,
						title,
						parent: page.parent_id ?? null,
						kind: String(page.kind ?? "page"),
						source: page.source_id ?? null,
						changed: changed[at] ?? null,
						begins: text === "" ? null : text.slice(0, 160),
						original: files[at]?.name ?? null,
						categories: { ...marks.get(page.id) },
					};
				});
			},
		},
		table: {
			about: "The columns and rows of a table, `total` counting all that fit.",
			input: {
				table: { type: "ref", to: PAGE, label: words("Table", "Tabelle"), required: true },
				...READ_INPUT,
			},
			run: async (tx, input) => {
				const page = await tx.get(PAGE, String(input.table));
				if (page?.kind !== "table") throw new Refused("There is no such table.");
				return { id: page.id, title: String(page.title), ...(await tables.read(tx, page.id, input)) };
			},
		},
		search: {
			about: "The passages that fit a question best, from pages and frequent questions, with the page's path. Ask again in other words when nothing fits.",
			input: {
				question: { type: "text", label: words("Question", "Frage"), required: true },
				where: {
					type: "text",
					long: true,
					label: words("Filter", "Filter"),
					about: 'JSON by the categories\' names: {"Client":"Müller","Date":{"min":"2026-01-01"}}',
				},
				limit: { type: "decimal", decimals: 0, label: words("At most", "Höchstens"), start: 8 },
			},
			run: async (tx, input) => {
				const marks = await marksOf(tx);
				const fits = await filterOf(tx, input.where);
				const pages = new Map((await tx.all(PAGE)).map((page) => [page.id, page]));
				const fitting = [...pages.values()].filter((page) => fits(page.id, marks));
				const texts: Text[] = await Promise.all(
					fitting.map(async (page) => ({
						id: page.id,
						kind: "page" as const,
						title: String(page.title),
						path: above(page, pages).map((one) => String(one.title)),
						text: page.kind === "table" ? await wordsOfTable(tx, page) : String(page.text ?? ""),
						also: Object.values(marks.get(page.id) ?? {})
							.flat()
							.join(" "),
					})),
				);
				if (input.where === null)
					for (const row of await tx.all("knowledge.question"))
						texts.push({
							id: row.id,
							kind: "question",
							title: String(row.question),
							path: [],
							text: String(row.answer ?? ""),
							also: "",
						});
				return found(texts, String(input.question), Math.min(30, Number(input.limit)));
			},
		},
	},
};
