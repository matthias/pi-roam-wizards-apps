// Apps in one place without a Pi: their records kept in memory, the other apps and the people found by name.

import type { App, Entry, FileInfo, Folders, Plain, Who } from "../kit/define.ts";
import {
	type Batch,
	type Call,
	type Keep,
	type Line,
	type Near,
	Records,
	type RecordsOptions,
	type SetLine,
} from "../kit/records.ts";
import type { Query, Wanted } from "../kit/shapes.ts";

/** What a store holds: kept as text, as a real one does. */
export class Shelf implements Keep {
	readonly #lines = new Map<string, string>();
	readonly #sets: SetLine[] = [];
	readonly #counters = new Map<string, number>();
	readonly #files = new Map<string, { readonly file: FileInfo; readonly bytes: Uint8Array }>();

	readonly #log = new Map<string, Entry>();

	async entry(id: string) {
		return this.#log.get(id);
	}
	async entries(record: string, limit: number, before?: Pick<Entry, "at" | "id">) {
		const place = ({ at, id }: Pick<Entry, "at" | "id">) => `${at} ${id}`;
		return [...this.#log.values()]
			.filter((entry) => entry.about.includes(record) && (before === undefined || place(entry) < place(before)))
			.sort((a, b) => (place(a) < place(b) ? 1 : -1))
			.slice(0, limit);
	}
	async load() {
		return {
			lines: [...this.#lines.values()].map((line) => JSON.parse(line) as Line),
			files: [...this.#files.values()].map(({ file }) => file),
			counters: new Map(this.#counters),
			last: this.#sets.length,
		};
	}
	async save({ put, gone, counters, set, undone, log }: Batch) {
		for (const entry of log) this.#log.set(entry.id, entry);
		for (const line of put) this.#lines.set(`${line.entity}:${line.row.id}`, JSON.stringify(line));
		for (const { entity, id } of gone) this.#lines.delete(`${entity}:${id}`);
		for (const [name, value] of counters) this.#counters.set(name, value);
		if (set === undefined) return;
		this.#sets.push(set);
		if (undone !== undefined) this.#sets[undone - 1] = { ...this.#sets[undone - 1]!, undoneBy: set.id };
	}
	async keepFile(file: FileInfo, bytes: Uint8Array) {
		this.#files.set(file.id, { file, bytes });
	}
	async bytesOf(file: string) {
		return this.#files.get(file)!.bytes;
	}
	async sets(limit: number, root?: { readonly entity: string; readonly id: string }) {
		return this.#sets
			.filter(
				({ changes }) =>
					root === undefined || changes.some((one) => one.root.entity === root.entity && one.root.id === root.id),
			)
			.toReversed()
			.slice(0, limit);
	}
	async set(id: string) {
		return this.#sets.find((set) => set.id === id);
	}
}

export const ANN: Who = { kind: "person", id: "ann", name: "Ann" };

export class Office {
	/** The apps that changed, in order. */
	readonly told: string[] = [];
	readonly #apps = new Map<string, Records>();
	readonly #near: Near;
	readonly #folders: Folders | undefined;

	/** `hidden`: apps that are there, but not for the caller. */
	constructor(
		apps: readonly App[],
		hidden: ReadonlySet<string> = new Set(),
		shelves = new Map<string, Shelf>(),
		outside: Pick<RecordsOptions, "fetches" | "textOf"> = {},
		folders?: Folders,
	) {
		this.#folders = folders;
		for (const app of apps)
			this.#apps.set(
				app.name,
				new Records(app, shelves.get(app.name) ?? new Shelf(), {
					...outside,
					changed: () => void this.told.push(app.name),
				}),
			);
		this.#near = {
			app: async (name, shown) => (shown && hidden.has(name) ? undefined : this.#apps.get(name)),
			person: async (id) => (id === ANN.id ? ANN.name : undefined),
		};
	}

	of(app: string): Records {
		return this.#apps.get(app)!;
	}
	remove(app: string): void {
		this.#apps.delete(app);
	}
	call(who: Who = ANN): Call {
		return { who, near: this.#near, ...(this.#folders === undefined ? {} : { folders: this.#folders }) };
	}

	find = (app: string, query: Query) => this.of(app).find(this.call(), query);
	record = (app: string, entity: string, id: string) => this.of(app).record(this.call(), entity, id);
	change = (app: string, who: Who, changes: readonly Wanted[]) => this.of(app).change(this.call(who), changes);
	act = (
		app: string,
		who: Who,
		at: { action: string; id?: string | undefined; input?: Record<string, Plain> | undefined },
	) => this.of(app).act(this.call(who), at);
	undo = (app: string, who: Who, set: string) => this.of(app).undo(this.call(who), set);
	look = (app: string, look: string, input: Record<string, Plain>) => this.of(app).look(this.call(), look, input);
	document = (app: string, entity: string, id: string) => this.of(app).document(this.call(), entity, id);
}
