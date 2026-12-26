// The records of one app in one place, held in memory while the app is used and searched there. Every write is made
// beside them, one after the other, and saved whole with its history: who, when, and each record before and after.
// Knows nothing of roles nor of how records are stored (`Keep`): its callers check the first and give the second.

import { createHash, randomBytes } from "node:crypto";
import {
	type Action,
	type App,
	type Done,
	type Drawn,
	type Entity,
	type EntityName,
	type Entry,
	type FetchAt,
	type Fetches,
	type Field,
	type FileInfo,
	type Folders,
	folded,
	type Log,
	namesOf,
	type Plain,
	type PlainRow,
	plainOf,
	Refused,
	type Stored,
	type StoredRow,
	storedOf,
	type Told,
	type Tx,
	type Who,
} from "./define.ts";
import type { ChangeSet, Child, Found, Query, RecordPage, Wanted } from "./shapes.ts";

export type Values = Readonly<Record<string, Stored>>;

/** The id of a single record (`Entity.single`). */
export const ONLY = "only";

/** A record as it is kept: `entity` without the app's name. */
export type Line = {
	readonly entity: string;
	readonly row: StoredRow;
	readonly made: string;
	readonly changed: string;
};

export type ChangeLine = {
	readonly entity: string;
	readonly record: string;
	/** The record it belongs to: itself, or its parent's. */
	readonly root: { readonly entity: string; readonly id: string };
	readonly title: string;
	/** Before and after: of a changed record only the fields that differ. */
	readonly before: StoredRow | undefined;
	readonly after: StoredRow | undefined;
	readonly wasLocked: boolean;
};

export type SetLine = {
	readonly seq: number;
	readonly id: string;
	readonly at: string;
	readonly who: Who;
	readonly action: string | undefined;
	readonly undoable: boolean;
	readonly undoes: string | undefined;
	readonly undoneBy: string | undefined;
	readonly changes: readonly ChangeLine[];
};

/** What one write leaves: kept whole or not at all. */
export type Batch = {
	readonly put: readonly Line[];
	readonly gone: readonly { readonly entity: string; readonly id: string }[];
	readonly counters: readonly (readonly [name: string, value: number])[];
	/** Its history; none when only derived fields were counted again. */
	readonly set: SetLine | undefined;
	/** The change set it takes back. */
	readonly undone: number | undefined;
	/** What it tells of the records (`Tx.log`). */
	readonly log: readonly Entry[];
};

/** Where the records of one app in one place are kept. */
export interface Keep {
	load(): Promise<{
		readonly lines: readonly Line[];
		readonly files: readonly FileInfo[];
		readonly counters: ReadonlyMap<string, number>;
		/** The `seq` of the last change set; 0 before the first. */
		readonly last: number;
	}>;
	save(batch: Batch): Promise<void>;
	keepFile(file: FileInfo, bytes: Uint8Array): Promise<void>;
	bytesOf(file: string): Promise<Uint8Array>;
	/** The last change sets, the newest first; with `root`, those that changed that record or a part of it. */
	sets(limit: number, root?: { readonly entity: string; readonly id: string }): Promise<readonly SetLine[]>;
	set(id: string): Promise<SetLine | undefined>;
	entry(id: string): Promise<Entry | undefined>;
	/** The last entries about one record, the newest first, after `before` in that order. */
	entries(record: string, limit: number, before?: Pick<Entry, "at" | "id">): Promise<readonly Entry[]>;
}

/** What is around an app: the other apps of its place, and the people of the Pi. */
export type Near = {
	/** The app `name` in the same place, there now; with `shown`, only where the caller may read it. */
	app(name: string, shown: boolean): Promise<Records | undefined>;
	/** The name of a person who signs in to this Pi. */
	person(id: string): Promise<string | undefined>;
};

/** Who calls, and what is around them. */
export type Call = { readonly who: Who; readonly near: Near; readonly folders?: Folders };

export type RecordsOptions = {
	/** Told after each write. */
	readonly changed: () => void;
	/** Reads the text in a file, where it has any. */
	readonly textOf?: ((name: string, bytes: Uint8Array) => Promise<string | undefined>) | undefined;
	readonly fetches?: Fetches | undefined;
	readonly now?: () => Date;
};

/** Records by their entity and id. */
interface Rows {
	get(entity: string, id: string): Line | undefined;
	all(entity: string): Iterable<Line>;
}

class Held implements Rows {
	readonly #lines = new Map<string, Map<string, Line>>();
	readonly files: Map<string, FileInfo>;
	readonly counters: Map<string, number>;
	last: number;

	constructor({ lines, files, counters, last }: Awaited<ReturnType<Keep["load"]>>) {
		for (const line of lines) this.put(line);
		this.files = new Map(files.map((file) => [file.id, file]));
		this.counters = new Map(counters);
		this.last = last;
	}

	get(entity: string, id: string): Line | undefined {
		return this.#lines.get(entity)?.get(id);
	}

	all(entity: string): Iterable<Line> {
		return this.#lines.get(entity)?.values() ?? [];
	}

	put(line: Line): void {
		const of = this.#lines.get(line.entity);
		if (of === undefined) this.#lines.set(line.entity, new Map([[line.row.id, line]]));
		else of.set(line.row.id, line);
	}

	remove(entity: string, id: string): void {
		this.#lines.get(entity)?.delete(id);
	}
}

export class Records {
	readonly app: App;
	readonly #keep: Keep;
	readonly #options: RecordsOptions;
	#held: Promise<Held> | undefined;
	/** The write before the next one. */
	#last: Promise<unknown> = Promise.resolve();

	constructor(app: App, keep: Keep, options: RecordsOptions) {
		this.app = app;
		this.#keep = keep;
		this.#options = options;
	}

	/** The records of an entity a query finds, their count, and the sums of their amounts. */
	async find(call: Call, query: Query): Promise<Found> {
		const other = this.#other(query.entity);
		if (other !== undefined) {
			const records = await call.near.app(other.app, true);
			return records === undefined
				? { rows: [], total: 0, sums: {}, missing: missing(other.app) }
				: records.find(call, { ...query, entity: other.entity });
		}
		const held = await this.#open();
		const entity = this.entityOf(query.entity);
		const found = [...held.all(query.entity)].filter(await this.#matching(call, entity, query));
		const sort = query.sort ?? entity.sort;
		found.sort(await this.#order(call, entity, sort, found));
		const offset = query.offset ?? 0;
		return {
			rows: await this.#plain(call, held, query.entity, found.slice(offset, offset + (query.limit ?? 50))),
			total: found.length,
			sums: Object.fromEntries(
				Object.entries(entity.fields)
					.filter(([, field]) => field.type === "decimal" && field.unit === "money")
					.map(([key, field]) => [
						key,
						plainOf(
							field,
							found.reduce((sum, { row }) => sum + Number(row[key] ?? 0), 0),
						) as number,
					]),
			),
		};
	}

	/** One record with its parts, what points at it, and what was done to it. */
	async record(call: Call, name: string, named: string): Promise<RecordPage | null> {
		const other = this.#other(name);
		if (other !== undefined)
			return (await (await call.near.app(other.app, true))?.record(call, other.entity, named)) ?? null;
		const held = await this.#open();
		const id = this.following(held, name)(named);
		const entity = this.entityOf(name);
		const line = held.get(name, id) ?? (await this.#unwritten(call, held, name, id));
		if (line === undefined) return null;
		const [row] = await this.#plain(call, held, name, [line]);
		const locked = this.lockOf(held, name, line.row);
		return {
			row: row!,
			...(locked === undefined ? {} : { locked }),
			children: await this.#children(call, held, name, id),
			history: (await this.#keep.sets(30, { entity: name, id })).map((set) => this.#told(set)),
			document: entity.document !== undefined,
		};
	}

	/** The record as its document; `null` for a record that is none. */
	async document(call: Call, name: string, id: string): Promise<Drawn | null> {
		const held = await this.#open();
		const draw = this.entityOf(name).document;
		const line = held.get(name, id);
		if (draw === undefined || line === undefined) return null;
		return draw(new Writing(this, held, call, this.#now(), "read"), line.row);
	}

	/** What the app itself works out from the records. */
	async look(call: Call, name: string, given: Readonly<Record<string, Plain>>): Promise<Told> {
		const looks = this.app.looks ?? {};
		if (!Object.hasOwn(looks, name))
			throw new Refused(`There is no "${name}". There are: ${Object.keys(looks).join(", ") || "none"}.`);
		const look = looks[name]!;
		return look.run(new Writing(this, await this.#open(), call, this.#now(), "read"), inputOf(look, given));
	}

	/** Keeps a file for a record to name, and reads the text in it. The same bytes under the same name are kept once. */
	async keep({ name, mime, bytes }: { readonly name: string; readonly mime: string; readonly bytes: Uint8Array }) {
		const id = await this.#kept({ name, mime, bytes });
		const text = await this.#options.textOf?.(name, bytes);
		return { id, ...(text === undefined ? {} : { text }) };
	}

	async #kept({ name, mime, bytes }: { readonly name: string; readonly mime: string; readonly bytes: Uint8Array }) {
		const id = createHash("sha256").update(`${name}\n${mime}\n`).update(bytes).digest("hex").slice(0, 32);
		await this.#queued(async (held) => {
			if (held.files.has(id)) return;
			const file = { id, name, mime, size: bytes.length };
			await this.#keep.keepFile(file, bytes);
			held.files.set(id, file);
		});
		return id;
	}

	/** What an action's fetch may use. */
	async #fetchAt(call: Call, id: string | undefined): Promise<FetchAt> {
		const held = await this.#open();
		return {
			id,
			records: new Writing(this, held, call, this.#now(), "read"),
			file: async (name) => {
				const file = held.files.get(name);
				return file === undefined ? undefined : { ...file, bytes: await this.#keep.bytesOf(name) };
			},
			keep: (file) => this.#kept(file),
			folders: call.folders ?? NO_FOLDERS,
		};
	}

	/** The file a record's field names. */
	async file(
		call: Call,
		name: string,
		id: string,
		field: string,
	): Promise<(FileInfo & { readonly bytes: Uint8Array }) | null> {
		const other = this.#other(name);
		if (other !== undefined)
			return (await (await call.near.app(other.app, true))?.file(call, other.entity, id, field)) ?? null;
		const held = await this.#open();
		if (visible(this.entityOf(name), field).type !== "file") throw new Refused(`"${field}" is no file.`);
		const file = held.files.get(String(held.get(name, id)?.row[field] ?? ""));
		return file === undefined ? null : { ...file, bytes: await this.#keep.bytesOf(file.id) };
	}

	/** The last change sets, the newest first. */
	async recent(limit = 10): Promise<ChangeSet[]> {
		return (await this.#keep.sets(limit)).map((set) => this.#told(set));
	}

	/** Makes, changes and deletes records, all of `wanted` or nothing. */
	change(call: Call, wanted: readonly Wanted[]): Promise<{ readonly set: string; readonly ids: readonly string[] }> {
		return this.#write(call, { undoable: true }, async (tx) => {
			const ids: string[] = [];
			for (const one of wanted) ids.push(await this.#wanted(tx, one));
			return { ids };
		});
	}

	/** What the app's own server code writes: any field, nothing to take back. */
	own(call: Call, fn: (tx: Tx) => Promise<void>): Promise<{ readonly set: string }> {
		return this.#write(call, { undoable: false }, async (tx) => {
			await fn(tx);
			return {};
		});
	}

	/** Runs an action. */
	async act(
		call: Call,
		at: {
			readonly action: string;
			readonly id?: string | undefined;
			readonly input?: Readonly<Record<string, Plain>> | undefined;
		},
	): Promise<Done & { readonly set: string }> {
		const action = this.action(at.action);
		const input = inputOf(action, at.input ?? {});
		const fetch = this.#options.fetches?.[at.action];
		const fetched = await fetch?.(input, await this.#fetchAt(call, at.id));
		return this.#write(call, { action: at.action, undoable: action.undo }, async (tx) => {
			if (action.on !== undefined) {
				if (at.id === undefined) throw new Refused(`"${at.action}" needs the id of a record of "${action.on}".`);
				await tx.need(this.nameOf(action.on), at.id);
			}
			for (const [key, field] of Object.entries(action.input ?? {}))
				if (field.type === "ref" && input[key] !== null) await tx.names(field, String(input[key]));
			return action.run(tx, { id: at.id ?? "", input, fetched });
		});
	}

	/** An action; refused when there is none of that name. */
	action(name: string): Action {
		const actions = this.app.actions ?? {};
		if (!Object.hasOwn(actions, name))
			throw new Refused(`There is no action "${name}". There are: ${Object.keys(actions).join(", ") || "none"}.`);
		return actions[name]!;
	}

	/** Takes a change set back, as a change set of its own; refused when a later change stands on it. */
	async undo(call: Call, id: string): Promise<{ readonly set: string }> {
		return this.#write(call, { undoable: true, undoes: id }, async (tx) => {
			const set = await this.#keep.set(id);
			if (set === undefined) throw new Refused("There is no such change here.");
			if (set.undoneBy !== undefined) throw new Refused("This change was taken back already.");
			if (!set.undoable) throw new Refused("This can't be taken back.");
			for (const change of set.changes.toReversed()) await this.#undoOne(tx, change);
			return { undone: set.seq };
		});
	}

	// ── what a write (`Writing`) and the other apps use ──────────────────────────────────────────────────────────────

	entityOf(name: string): Entity {
		const { entities } = this.app;
		if (!Object.hasOwn(entities, name))
			throw new Refused(`There is no "${name}". There are: ${Object.keys(entities).join(", ")}.`);
		return entities[name]!;
	}

	nameOf(entity: string): EntityName {
		return `${this.app.name}.${entity}`;
	}

	/** Its records as they are now, for the code of another app of the same place. */
	async reading(call: Call): Promise<Tx> {
		return new Writing(this, await this.#open(), call, this.#now(), "read");
	}

	/** What each record of `entity` is called, by its id. */
	async titles(entity: string): Promise<ReadonlyMap<string, string>> {
		const held = await this.#open();
		const { title } = this.entityOf(entity);
		return new Map([...held.all(entity)].map(({ row }) => [row.id, String(row[title] ?? "")]));
	}

	/** The place each record's own thing lies in, for those with one (`Entity.liesIn`). */
	async places(entity: string): Promise<ReadonlyMap<string, string>> {
		const { liesIn } = this.entityOf(entity);
		if (liesIn === undefined) return new Map();
		const held = await this.#open();
		return new Map(
			[...held.all(entity)].flatMap(({ row }) => (row[liesIn] ? [[row.id, String(row[liesIn])] as const] : [])),
		);
	}

	/** What a record is called; none when there is no such record. */
	async titleOf(entity: string): Promise<(id: string) => string | undefined> {
		const held = await this.#open();
		const { title } = this.entityOf(entity);
		const current = this.following(held, entity);
		return (id) => {
			const row = held.get(entity, current(id))?.row;
			return row === undefined ? undefined : String(row[title] ?? "");
		};
	}

	/** Which record an id means now: the one that took its place where it is gone (`Entity.became`), else itself. */
	async current(entity: string): Promise<(id: string) => string> {
		return this.following(await this.#open(), entity);
	}

	following(rows: Rows, name: string): (id: string) => string {
		const { became } = this.entityOf(name);
		if (became === undefined) return (id) => id;
		const next = new Map<string, string>();
		for (const { row } of rows.all(became.entity)) next.set(String(row[became.was]), String(row[became.now]));
		return (id) => {
			let now: string | undefined = id;
			for (let steps = 0; now !== undefined && steps <= next.size; steps++) {
				if (rows.get(name, now) !== undefined) return now;
				now = next.get(now);
			}
			return id;
		};
	}

	entry(id: string): Promise<Entry | undefined> {
		return this.#keep.entry(id);
	}

	/** The last entries about any of `records`, each once. */
	async entries(records: readonly string[], limit: number, before?: Pick<Entry, "at" | "id">): Promise<Entry[]> {
		const found = new Map<string, Entry>();
		for (const record of new Set(records))
			for (const entry of await this.#keep.entries(record, limit, before)) found.set(entry.id, entry);
		return [...found.values()].sort((a, b) => compared(b.at, a.at) || compared(b.id, a.id)).slice(0, limit);
	}

	/** Every ref field of the app pointing at its own `entity`. */
	pointingAt(entity: string): readonly { readonly entity: string; readonly field: string }[] {
		const to = this.nameOf(entity);
		return Object.entries(this.app.entities).flatMap(([name, { fields }]) =>
			Object.entries(fields)
				.filter(([, field]) => field.type === "ref" && field.to === to)
				.map(([field]) => ({ entity: name, field })),
		);
	}

	/** The record a record belongs to in the end: itself, or its parent's. */
	rootOf(rows: Rows, name: string, row: StoredRow): { readonly entity: string; readonly id: string } {
		const parent = this.entityOf(name).parent;
		if (parent === undefined) return { entity: name, id: row.id };
		const { entity } = namesOf(parent.entity);
		const id = String(row[parent.field]);
		const above = rows.get(entity, id);
		return above === undefined ? { entity, id } : this.rootOf(rows, entity, above.row);
	}

	/** Why `row` can't be changed: its own lock, or that of what it belongs to. */
	lockOf(rows: Rows, name: string, row: StoredRow): string | undefined {
		const { locked, parent } = this.entityOf(name);
		const own = locked?.(row);
		if (own !== undefined || parent === undefined) return own;
		const { entity } = namesOf(parent.entity);
		const above = rows.get(entity, String(row[parent.field]));
		return above === undefined ? undefined : this.lockOf(rows, entity, above.row);
	}

	// ── reading ──────────────────────────────────────────────────────────────────────────────────────────────────────

	#open(): Promise<Held> {
		this.#held ??= this.#keep.load().then(
			(loaded) => new Held(loaded),
			(error) => {
				this.#held = undefined;
				throw error;
			},
		);
		return this.#held;
	}

	/** The app and entity of `<app>.<entity>` when it is one this app shows of another. */
	#other(name: string): { readonly app: string; readonly entity: string } | undefined {
		const other = namesOf(name as EntityName);
		return this.app.uses?.includes(other.app) ? other : undefined;
	}

	/** A single record nobody wrote yet, with what it starts with. */
	async #unwritten(call: Call, held: Held, name: string, id: string): Promise<Line | undefined> {
		if (id !== ONLY || !this.entityOf(name).single) return undefined;
		const now = this.#now();
		const row = await new Writing(this, held, call, now, "read").only(this.nameOf(name));
		return { entity: name, row, made: now.toISOString(), changed: now.toISOString() };
	}

	async #children(call: Call, held: Held, name: string, id: string): Promise<Child[]> {
		const children: Child[] = [];
		for (const { entity, field } of this.pointingAt(name)) {
			const { parent, sort } = this.entityOf(entity);
			const part = parent?.entity === this.nameOf(name) && parent.field === field;
			const lines = [...held.all(entity)].filter(({ row }) => row[field] === id);
			if (lines.length === 0 && !part) continue;
			lines.sort(await this.#order(call, this.entityOf(entity), sort, lines));
			children.push({ entity, part, rows: await this.#plain(call, held, entity, lines.slice(0, 500)) });
		}
		return children;
	}

	/** Records as agents and pages get them, each ref with its record's title beside it (`<field>_title`). */
	async #plain(call: Call, held: Held, name: string, lines: readonly Line[]): Promise<PlainRow[]> {
		const shown = Object.entries(this.entityOf(name).fields).filter(([, field]) => !field.hidden);
		const calls = new Map<string, (row: StoredRow) => string | null>();
		const currents = new Map<string, (id: string) => string>();
		for (const [key, field] of shown) {
			if (field.type === "ref") {
				calls.set(key, await this.#called(call, key, field, lines));
				currents.set(key, await this.#currentOf(call, field));
			} else if (field.type === "file")
				calls.set(key, (row) => {
					const file = held.files.get(String(row[key]));
					return file === undefined ? "" : fileText(file);
				});
		}
		return lines.map(({ row, made, changed }) => {
			const plain: Record<string, Plain> = {};
			for (const [key, field] of shown) {
				const value = plainOf(field, row[key] ?? null);
				const title = value ? calls.get(key)?.(row) : undefined;
				plain[key] = title === null ? null : value ? (currents.get(key)?.(String(value)) ?? value) : value;
				if (typeof title === "string") plain[`${key}_title`] = title;
			}
			return { ...plain, id: row.id, created_at: made, updated_at: changed };
		});
	}

	/** What the record a ref field names is called: as it is now, else as it was when it was named; `null`: let go. */
	async #called(
		call: Call,
		key: string,
		field: Field & { type: "ref" },
		lines: readonly Line[],
	): Promise<(row: StoredRow) => string | null> {
		const { app, entity } = namesOf(field.to);
		const records = app === this.app.name ? this : await call.near.app(app, true);
		const titleOf = await records?.titleOf(entity);
		const people = new Map<string, string | undefined>();
		if (field.people)
			for (const id of new Set(lines.map(({ row }) => String(row[key] ?? ""))))
				if (id !== "" && titleOf?.(id) === undefined) people.set(id, await call.near.person(id));
		return (row) =>
			titleOf?.(String(row[key])) ??
			people.get(String(row[key])) ??
			(titleOf !== undefined && field.releases ? null : String(row[`${key}_title`] ?? ""));
	}

	/** Which record the ids in a ref field mean now. */
	async #currentOf(call: Call, field: Field & { type: "ref" }): Promise<(id: string) => string> {
		const { app, entity } = namesOf(field.to);
		const records = app === this.app.name ? this : await call.near.app(app, true);
		return (await records?.current(entity)) ?? ((id) => id);
	}

	async #matching(call: Call, entity: Entity, { search, filter = [] }: Query): Promise<(line: Line) => boolean> {
		const currents = new Map<string, (id: string) => string>();
		for (const { field: name } of filter) {
			const field = entity.fields[name];
			if (field?.type === "ref") currents.set(name, await this.#currentOf(call, field));
		}
		const words = folded(search ?? "")
			.split(/\s+/)
			.filter(Boolean);
		const tests = filter.map(({ field: name, is, value = null }): ((line: Line) => boolean) => {
			const field = name === "id" ? ID : visible(entity, name);
			if (is === "has") {
				const word = `,${String(value ?? "").toLowerCase()},`;
				return ({ row }) => `,${String(row[name] ?? "").toLowerCase()},`.includes(word);
			}
			if (is === "empty") return ({ row }) => (row[name] ?? null) === null;
			if (is === "set") return ({ row }) => (row[name] ?? null) !== null;
			const current = currents.get(name);
			const meant = (one: Stored) => (one === null || current === undefined ? one : current(String(one)));
			const wanted = meant(storedOf(name, field, value));
			if (is === "not") return ({ row }) => meant(row[name] ?? null) !== wanted;
			const fits = COMPARED[is];
			return ({ row }) => {
				const now = meant(row[name] ?? null);
				return now !== null && wanted !== null && fits(now, wanted);
			};
		});
		return (line) => {
			if (!tests.every((test) => test(line))) return false;
			if (words.length === 0) return true;
			const text = searchOf(entity, line.row);
			return words.every((word) => text.includes(word));
		};
	}

	async #order(
		call: Call,
		entity: Entity,
		{ field: name, down }: { readonly field: string; readonly down?: boolean | undefined },
		lines: readonly Line[],
	): Promise<(a: Line, b: Line) => number> {
		const way = down ? -1 : 1;
		const last = (a: Line, b: Line) => way * compared(a.made, b.made) || compared(a.row.id, b.row.id);
		if (name === "created_at") return last;
		if (name === "updated_at") return (a, b) => way * compared(a.changed, b.changed) || compared(a.row.id, b.row.id);
		const field = visible(entity, name);
		const called = field.type === "ref" ? await this.#called(call, name, field, lines) : undefined;
		const keyOf = ({ row }: Line): Stored =>
			called === undefined ? (row[name] ?? null) : row[name] ? called(row) || null : null;
		const by = field.type === "text" || field.type === "ref" ? alphabetic : compared;
		return (a, b) => {
			const [x, y] = [keyOf(a), keyOf(b)];
			if (x === null || y === null) return way * (Number(x !== null) - Number(y !== null)) || last(a, b);
			return way * by(x, y) || last(a, b);
		};
	}

	/** A change set as its reader sees it: which fields each change wrote. */
	#told({ id, at, who, action, undoes, undoable, undoneBy, changes }: SetLine): ChangeSet {
		return {
			id,
			at,
			who: who.name,
			whoKind: who.kind,
			...(action === undefined ? {} : { action }),
			...(undoes === undefined ? {} : { undoes }),
			undoable: undoable && undoneBy === undefined,
			changes: changes.map(({ entity, record, root, title, before, after }) => {
				const known = Object.entries(this.app.entities[entity]?.fields ?? {}).filter(
					([key, field]) => !field.hidden && !field.derived && (before?.[key] ?? null) !== (after?.[key] ?? null),
				);
				const values = (row: StoredRow) =>
					Object.fromEntries(
						known
							.filter(([, field]) => !(field.type === "text" && field.long))
							.map(([key, field]) => [key, plainOf(field, row[key] ?? null)]),
					);
				return {
					entity: this.nameOf(entity),
					id: record,
					root: root.id,
					title,
					kind: before === undefined ? "made" : after === undefined ? "deleted" : "changed",
					fields: known.map(([key]) => key),
					...(before === undefined || after === undefined ? {} : { before: values(before), after: values(after) }),
				};
			}),
		};
	}

	// ── writing ──────────────────────────────────────────────────────────────────────────────────────────────────────

	#write<T extends object>(
		call: Call,
		about: { readonly action?: string; readonly undoable: boolean; readonly undoes?: string },
		fn: (tx: Writing) => Promise<T & { readonly undone?: number }>,
	): Promise<T & { readonly set: string }> {
		return this.#queued(async (held) => {
			const tx = new Writing(this, held, call, this.#now(), "write");
			const { undone, ...answer } = await fn(tx);
			await tx.settle();
			const changes = tx.changes();
			const log = tx.entries();
			if (changes.length > 0 || undone !== undefined || log.length > 0) {
				const batch: Batch = {
					...tx.written(),
					set:
						undone === undefined && changes.every((change) => this.#onlyDerived(change))
							? undefined
							: {
									seq: held.last + 1,
									id: tx.set,
									at: tx.at,
									who: call.who,
									action: about.action,
									undoable: about.undoable,
									undoes: about.undoes,
									undoneBy: undefined,
									changes,
								},
					undone,
					log,
				};
				await this.#keep.save(batch);
				for (const line of batch.put) held.put(line);
				for (const { entity, id } of batch.gone) held.remove(entity, id);
				for (const [name, value] of batch.counters) held.counters.set(name, value);
				held.last = batch.set?.seq ?? held.last;
				this.#options.changed();
			}
			return { ...(answer as unknown as T), set: tx.set };
		});
	}

	#onlyDerived({ entity, before, after }: ChangeLine): boolean {
		if (before === undefined || after === undefined) return false;
		const { fields } = this.entityOf(entity);
		return Object.keys(after).every((key) => key === "id" || fields[key]?.derived === true);
	}

	/** One of an agent's or a person's changes: only the fields they may set, only while the record is open. */
	async #wanted(tx: Writing, { entity: name, id, as, set = {}, was, remove }: Wanted): Promise<string> {
		const entity = this.entityOf(name);
		const full = this.nameOf(name);
		const before = id === undefined ? undefined : await tx.get(full, id);
		const elsewhere = before === undefined ? undefined : entity.elsewhere?.(before);
		const values: Record<string, Stored> = {};
		for (const [key, value] of Object.entries(set)) {
			const field = visible(entity, key);
			if (field.by === "app")
				throw new Refused(`"${key}" is set by the app, not by hand.${field.about ? ` ${field.about}` : ""}`);
			const stored = storedOf(key, field, value);
			if (elsewhere?.fields.includes(key) && stored !== (before?.[key] ?? null)) throw new Refused(elsewhere.says);
			values[key] = stored;
			if (stored === null || stored === before?.[key]) continue;
			if (field.type === "ref") await tx.names(field, String(stored));
			if (field.type === "file" && (await tx.file(String(stored))) === undefined)
				throw new Refused(`"${key}" names a file that was not kept.`);
		}
		if (id === undefined) {
			if (remove) throw new Refused("To delete a record, give its id.");
			if (entity.single) throw new Refused(`There is one ${entity.label.en} only: change it with the id "${ONLY}".`);
			const parent = entity.parent;
			if (parent !== undefined) {
				if (!values[parent.field]) throw new Refused(`A new ${entity.label.en} needs "${parent.field}".`);
				await tx.open(parent.entity, String(values[parent.field]));
			}
			if (as !== undefined && (await tx.get(full, as)) !== undefined)
				throw new Refused(`The id "${as}" is taken by another ${entity.label.en}.`);
			return tx.insert(full, values, as);
		}
		if (entity.single) await tx.only(full);
		const now = await tx.open(full, id);
		for (const [key, value] of Object.entries(was ?? {})) {
			const field = visible(entity, key);
			const kept = plainOf(field, now[key] ?? null);
			const current = field.type === "ref" && kept ? (await this.#currentOf(tx.call, field))(String(kept)) : kept;
			// A record another app deleted is shown as none.
			if (current !== value && !(value === null && field.type === "ref" && field.releases))
				throw new Refused(`Someone changed "${field.label.en}" meanwhile: it is "${current ?? ""}" now.`);
		}
		if (remove) {
			if (entity.single) throw new Refused(`The ${entity.label.en} can't be deleted.`);
			await tx.remove(full, id);
			return id;
		}
		if (entity.parent !== undefined && Object.hasOwn(values, entity.parent.field))
			throw new Refused(`A ${entity.label.en} stays where it is: "${entity.parent.field}" can't be changed.`);
		await tx.update(full, id, values);
		return id;
	}

	async #undoOne(tx: Writing, change: ChangeLine): Promise<void> {
		const { fields } = this.entityOf(change.entity);
		const name = this.nameOf(change.entity);
		const { before, after, record: id } = change;
		const now = await tx.get(name, id);
		const changedSince = new Refused(`"${change.title}" was changed again since. Take that back first.`);
		if ((now === undefined) !== (after === undefined)) throw changedSince;
		const back: Record<string, Stored> = {};
		if (now !== undefined && after !== undefined) {
			for (const [key, field] of Object.entries(fields)) {
				if (field.derived) continue;
				const wrote = before === undefined || (before[key] ?? null) !== (after[key] ?? null);
				if (!wrote) continue;
				if ((now[key] ?? null) !== (after[key] ?? null)) throw changedSince;
				back[key] = before?.[key] ?? null;
				if (field.type === "ref") back[`${key}_title`] = before?.[`${key}_title`] ?? null;
			}
			const lock = tx.lockOf(name, now);
			if (lock !== undefined && !change.wasLocked) throw new Refused(lock);
		}
		if (before === undefined) return tx.remove(name, id);
		if (after === undefined) return tx.restore(name, before);
		await tx.update(name, id, back);
	}

	#queued<T>(fn: (held: Held) => Promise<T>): Promise<T> {
		const run = async () => fn(await this.#open());
		const next = this.#last.then(run, run);
		this.#last = next.catch(() => {});
		return next;
	}

	#now(): Date {
		return this.#options.now?.() ?? new Date();
	}
}

/** One write as an app's code sees it (`Tx`), beside the records until it is saved. */
class Writing implements Tx {
	readonly set = newId();
	readonly at: string;
	readonly today: string;
	/** What it wrote, by `<entity>:<id>`; `undefined` for a record it deleted. */
	readonly #over = new Map<string, { readonly entity: string; readonly id: string; line: Line | undefined }>();
	readonly #touched = new Map<
		string,
		{
			readonly entity: string;
			readonly id: string;
			readonly before: StoredRow | undefined;
			readonly root: { readonly entity: string; readonly id: string };
			readonly wasLocked: boolean;
		}
	>();
	readonly #roots = new Map<string, { readonly entity: string; readonly id: string }>();
	readonly #counters = new Map<string, number>();
	readonly #others = new Map<string, Promise<Tx | undefined>>();
	readonly #records: Records;
	readonly #held: Held;
	readonly call: Call;
	readonly #entries = new Map<string, Entry>();
	readonly log: Log;
	readonly #mode: "read" | "write";
	readonly #rows: Rows;

	constructor(records: Records, held: Held, call: Call, now: Date, mode: "read" | "write") {
		this.#records = records;
		this.#held = held;
		this.call = call;
		this.#mode = mode;
		this.at = now.toISOString();
		// The organization's day, not Greenwich's: the server runs in the organization's time zone.
		this.today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
			.map((part) => String(part).padStart(2, "0"))
			.join("-");
		const over = this.#over;
		this.#rows = {
			get: (entity, id) => {
				const written = over.get(`${entity}:${id}`);
				return written === undefined ? held.get(entity, id) : written.line;
			},
			*all(entity) {
				for (const line of held.all(entity)) if (!over.has(`${entity}:${line.row.id}`)) yield line;
				for (const written of over.values())
					if (written.entity === entity && written.line !== undefined) yield written.line;
			},
		};
		this.log = {
			idOf: (key) => createHash("sha256").update(key).digest("hex").slice(0, 24),
			get: async (id) => this.#entries.get(id) ?? (await records.entry(id)),
			put: (entry) => {
				if (mode === "read") throw new Error("wizards: this only reads");
				this.#entries.set(entry.id, entry);
			},
			of: (about, limit, before) => records.entries(about, limit, before),
		};
	}

	get who(): Who {
		return this.call.who;
	}

	async has(name: string): Promise<boolean> {
		return (await this.#other(name)) !== undefined;
	}

	async file(id: string): Promise<FileInfo | undefined> {
		return this.#held.files.get(id);
	}

	async get(name: EntityName, id: string): Promise<StoredRow | undefined> {
		const { app, entity } = namesOf(name);
		if (app !== this.#records.app.name) return (await this.#other(app))?.get(name, id);
		this.#records.entityOf(entity);
		const written = this.#rows.get(entity, id)?.row;
		// A write changes the record it names and no other.
		if (written !== undefined || this.#mode === "write") return written;
		return this.#rows.get(entity, this.#records.following(this.#rows, entity)(id))?.row;
	}

	async changed(name: EntityName, id: string): Promise<string | undefined> {
		const { app, entity } = namesOf(name);
		if (app !== this.#records.app.name) return (await this.#other(app))?.changed(name, id);
		return this.#rows.get(entity, id)?.changed;
	}

	/** The record, refused when there is none. */
	async need(name: EntityName, id: string): Promise<StoredRow> {
		const row = await this.get(name, id);
		if (row === undefined)
			throw new Refused(`There is no ${this.#records.entityOf(namesOf(name).entity).label.en} with the id "${id}".`);
		return row;
	}

	/** Refuses an `id` that names nothing a ref field may name. */
	async names(field: Field & { type: "ref" }, id: string): Promise<void> {
		if (field.people && (await this.call.near.person(id)) !== undefined) return;
		const { app, entity } = namesOf(field.to);
		// Only what the caller may read there: a document copies from it.
		if (app !== this.#records.app.name && (await this.call.near.app(app, true)) === undefined)
			throw new Refused(missing(app));
		if ((await this.get(field.to, id)) === undefined)
			throw new Refused(`There is no ${entity.replaceAll("_", " ")} with the id "${id}".`);
	}

	/** The record, refused when there is none or it can't be changed any more. */
	async open(name: EntityName, id: string): Promise<StoredRow> {
		const row = await this.need(name, id);
		const lock = this.lockOf(name, row);
		if (lock !== undefined) throw new Refused(lock);
		return row;
	}

	lockOf(name: EntityName, row: StoredRow): string | undefined {
		return this.#records.lockOf(this.#rows, namesOf(name).entity, row);
	}

	async only(name: EntityName): Promise<StoredRow> {
		const { app, entity } = namesOf(name);
		if (app !== this.#records.app.name) return (await this.#other(app))?.only(name) ?? { id: ONLY };
		const line = this.#rows.get(entity, ONLY);
		if (line !== undefined) return line.row;
		const values = await this.#started(entity, {});
		if (this.#mode === "read") return { ...values, id: ONLY };
		await this.#insert(entity, ONLY, values);
		return this.need(name, ONLY);
	}

	async all(name: EntityName, where: Values = {}): Promise<readonly StoredRow[]> {
		const { app, entity } = namesOf(name);
		if (app !== this.#records.app.name) return (await this.#other(app))?.all(name, where) ?? [];
		const { sort } = this.#records.entityOf(entity);
		const keys = Object.keys(where);
		const by = ({ made, changed, row }: Line): Stored =>
			sort.field === "created_at" ? made : sort.field === "updated_at" ? changed : (row[sort.field] ?? null);
		return [...this.#rows.all(entity)]
			.filter(({ row }) => keys.every((key) => (row[key] ?? null) === where[key]))
			.sort((a, b) => {
				const [x, y] = [by(a), by(b)];
				const order = x === null || y === null ? Number(x !== null) - Number(y !== null) : compared(x, y);
				return (sort.down ? -order : order) || compared(a.made, b.made) || compared(a.row.id, b.row.id);
			})
			.map(({ row }) => row);
	}

	async insert(name: EntityName, values: Values, id = newId()): Promise<string> {
		const entity = this.#own(name);
		await this.#insert(entity, id, await this.#started(entity, values));
		return id;
	}

	async update(name: EntityName, id: string, values: Values): Promise<void> {
		const entity = this.#own(name);
		await this.need(name, id);
		const line = this.#rows.get(entity, id)!;
		const next = { ...line.row, ...values, id };
		this.#required(entity, next);
		this.#touch(entity, id, line.row);
		if (Object.keys(values).length === 0) return;
		this.#put({ ...line, row: await this.#titled(entity, next, line.row), changed: this.at });
	}

	async remove(name: EntityName, id: string): Promise<void> {
		const own = this.#own(name);
		const row = await this.need(name, id);
		const { title, goes } = this.#records.entityOf(own);
		await goes?.(this, row);
		for (const at of this.#records.pointingAt(own)) {
			const entity = this.#records.entityOf(at.entity);
			const other = this.#records.nameOf(at.entity);
			const rows = await this.all(other, { [at.field]: id });
			const part = entity.parent?.entity === name && entity.parent.field === at.field;
			const field = entity.fields[at.field]!;
			if (part) for (const child of rows) await this.remove(other, child.id);
			else if (field.type === "ref" && field.releases)
				for (const { id } of rows) await this.update(other, id, { [at.field]: null });
			else if (rows.length > 0)
				throw new Refused(
					`"${row[title]}" is still used by ${rows.length} × ${entity.label.en} ("${rows[0]![entity.title]}").`,
				);
		}
		this.#touch(own, id, row);
		this.#over.set(`${own}:${id}`, { entity: own, id, line: undefined });
	}

	/** Puts a deleted record back as it was. */
	async restore(name: EntityName, { id, ...values }: StoredRow): Promise<void> {
		const entity = this.#own(name);
		for (const [key, field] of Object.entries(this.#records.entityOf(entity).fields))
			if (field.type === "ref" && values[key] && namesOf(field.to).app === this.#records.app.name)
				await this.need(field.to, String(values[key]));
		await this.#insert(entity, id, values);
	}

	async next(name: string): Promise<number> {
		const value = (this.#counters.get(name) ?? this.#held.counters.get(name) ?? 0) + 1;
		this.#counters.set(name, value);
		return value;
	}

	/** Counts the derived fields of every record touched. */
	async settle(): Promise<void> {
		for (const { entity, id } of [...this.#roots.values()]) {
			const settle = this.#records.entityOf(entity).settle;
			if (settle !== undefined && this.#rows.get(entity, id) !== undefined) await settle(this, id);
		}
	}

	/** What it changed, a record that ended as it began left out. */
	changes(): ChangeLine[] {
		return [...this.#touched.values()]
			.map(({ entity, id, before, root, wasLocked }) => {
				const after = this.#rows.get(entity, id)?.row;
				const title = String((after ?? before)?.[this.#records.entityOf(entity).title] ?? "");
				return { entity, record: id, root, title, before, after, wasLocked };
			})
			.filter(({ before, after }) => !same(before, after))
			.map((change) => ({ ...change, ...differing(change) }));
	}

	/** What it told of the records. */
	entries(): readonly Entry[] {
		return [...this.#entries.values()];
	}

	written(): Pick<Batch, "put" | "gone" | "counters"> {
		const written = [...this.#over.values()];
		return {
			put: written.flatMap(({ line }) => (line === undefined ? [] : [line])),
			gone: written.flatMap(({ entity, id, line }) => (line === undefined ? [{ entity, id }] : [])),
			counters: [...this.#counters],
		};
	}

	/** Another app of the same place, to read. */
	#other(app: string): Promise<Tx | undefined> {
		let other = this.#others.get(app);
		if (other === undefined) {
			other = this.call.near.app(app, false).then((records) => records?.reading(this.call));
			this.#others.set(app, other);
		}
		return other;
	}

	/** The entity's own name; another app's records are that app's to change. */
	#own(name: EntityName): string {
		const { app, entity } = namesOf(name);
		if (app !== this.#records.app.name) throw new Error(`wizards: ${name} is written by its own app`);
		return entity;
	}

	#put(line: Line): void {
		this.#over.set(`${line.entity}:${line.row.id}`, { entity: line.entity, id: line.row.id, line });
	}

	async #insert(name: string, id: string, values: Values): Promise<void> {
		this.#required(name, values);
		const row = await this.#titled(name, { ...values, id }, undefined);
		this.#put({ entity: name, row, made: this.at, changed: this.at });
		this.#touch(name, id, undefined);
	}

	async #started(name: string, values: Values): Promise<Values> {
		const entity = this.#records.entityOf(name);
		const all: Record<string, Stored> = {};
		for (const [key, field] of Object.entries(entity.fields)) all[key] = values[key] ?? field.start ?? null;
		return { ...all, ...(await entity.start?.(this, values)) };
	}

	/** `row` with what the records of other apps it names are called, for when they are gone. */
	async #titled(name: string, row: StoredRow, before: StoredRow | undefined): Promise<StoredRow> {
		const titles: Record<string, Stored> = {};
		for (const [key, field] of Object.entries(this.#records.entityOf(name).fields)) {
			if (field.type !== "ref") continue;
			const { app, entity } = namesOf(field.to);
			if (app === this.#records.app.name) continue;
			const id = row[key];
			if (!id) {
				titles[`${key}_title`] = null;
				continue;
			}
			const records = await this.call.near.app(app, false);
			titles[`${key}_title`] =
				(await records?.titleOf(entity))?.(String(id)) ??
				(field.people ? await this.call.near.person(String(id)) : undefined) ??
				(before === undefined || before[key] === id ? row[`${key}_title`] : undefined) ??
				null;
		}
		return { ...row, ...titles };
	}

	#required(name: string, row: Values): void {
		const { label, fields } = this.#records.entityOf(name);
		for (const [key, field] of Object.entries(fields))
			if (field.required && (row[key] ?? null) === null) throw new Refused(`A ${label.en} needs "${key}".`);
	}

	/** Remembers a record as it was before this write, once. */
	#touch(entity: string, id: string, before: StoredRow | undefined): void {
		if (this.#mode === "read") throw new Error("wizards: this only reads");
		const key = `${entity}:${id}`;
		const row = before ?? this.#rows.get(entity, id)!.row;
		const root = this.#records.rootOf(this.#rows, entity, row);
		this.#roots.set(`${root.entity}:${root.id}`, root);
		if (this.#touched.has(key)) return;
		const wasLocked = before !== undefined && this.#records.lockOf(this.#rows, entity, before) !== undefined;
		this.#touched.set(key, { entity, id, before, root, wasLocked });
	}
}

const NO_FOLDERS: Folders = {
	reached: () => Promise.reject(new Refused("There are no folders here.")),
	chosen: () => Promise.reject(new Refused("There are no folders here.")),
};

/** Why another app's records can't be named or read. */
const missing = (app: string) => `The app "${app}" is not in this place, or you may not read it.`;

const ID: Field = { type: "text", label: { en: "Id", de: "Id" } };

type Value = string | number;
const compared = (a: Value, b: Value): number => (a < b ? -1 : a > b ? 1 : 0);
const letters = new Intl.Collator("de", { sensitivity: "accent" });
const alphabetic = (a: Value, b: Value): number => letters.compare(String(a), String(b));

const COMPARED = {
	equal: (a: Value, b: Value) => a === b,
	below: (a: Value, b: Value) => a < b,
	above: (a: Value, b: Value) => a > b,
	"at most": (a: Value, b: Value) => a <= b,
	"at least": (a: Value, b: Value) => a >= b,
} as const;

/** Whether two states of a record hold the same: a field left out is an empty one. */
function same(a: StoredRow | undefined, b: StoredRow | undefined): boolean {
	if (a === undefined || b === undefined) return a === b;
	return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => (a[key] ?? null) === (b[key] ?? null));
}

/** Of a changed record only the fields that differ: a history of long texts keeps each once. */
function differing({ before, after }: Pick<ChangeLine, "before" | "after">): Pick<ChangeLine, "before" | "after"> {
	if (before === undefined || after === undefined) return { before, after };
	const keys = Object.keys({ ...before, ...after }).filter((key) => (before[key] ?? null) !== (after[key] ?? null));
	const only = (row: StoredRow): StoredRow => ({
		...Object.fromEntries(keys.map((key) => [key, row[key] ?? null])),
		id: row.id,
	});
	return { before: only(before), after: only(after) };
}

/** A field agents and pages may name; refused when there is none, naming those there are. */
function visible(entity: Entity, name: string): Field {
	const field = Object.hasOwn(entity.fields, name) ? entity.fields[name] : undefined;
	if (field === undefined || field.hidden) {
		const names = Object.entries(entity.fields).filter(([, one]) => !one.hidden);
		throw new Refused(`A ${entity.label.en} has no "${name}". It has: ${names.map(([key]) => key).join(", ")}.`);
	}
	return field;
}

/** `plan.pdf (application/pdf, 120 KB)`. */
const fileText = ({ name, mime, size }: FileInfo) => `${name} (${mime}, ${Math.ceil(size / 1024)} KB)`;

function inputOf(action: Pick<Action, "input">, given: Readonly<Record<string, Plain>>): Values {
	const fields = action.input ?? {};
	for (const key of Object.keys(given))
		if (!Object.hasOwn(fields, key))
			throw new Refused(`It takes no "${key}". It takes: ${Object.keys(fields).join(", ") || "nothing"}.`);
	return Object.fromEntries(
		Object.entries(fields).map(([key, field]) => [
			key,
			storedOf(key, field, given[key] ?? plainOf(field, field.start ?? null)),
		]),
	);
}

const searched = new WeakMap<StoredRow, string>();

/** All texts of a record as the search compares them; a record changed is another object. */
function searchOf(entity: Entity, row: StoredRow): string {
	let text = searched.get(row);
	if (text === undefined) {
		text = folded(
			Object.entries(entity.fields)
				.filter(([, field]) => field.type === "text" && !field.hidden)
				.map(([key]) => row[key] ?? "")
				.join(" "),
		);
		searched.set(row, text);
	}
	return text;
}

const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";

/** An id short enough for a model to copy: 12 of 31 letters, 59 bits. */
function newId(): string {
	let id = "";
	while (id.length < 12) {
		for (const byte of randomBytes(16)) if (byte < 248 && id.length < 12) id += LETTERS[byte % LETTERS.length];
	}
	return id;
}
