// Where an app keeps its records: tables of its own in Pi Roam's store, every row with the id of the app's thing it
// belongs to. A record's fields are one JSON value, so a new field changes no table.

import {
	and,
	BACKGROUND_CONTEXT,
	bool,
	contribute,
	eq,
	type FacetHost,
	int,
	json,
	lt,
	map,
	method,
	nul,
	num,
	obj,
	opt,
	type PiRoamPrincipal,
	plugin,
	query,
	str,
	type TableItem,
	ThingId,
	union,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import type { Minutely } from "./clock.ts";
import type { App, Entry, Fetches, FileInfo, StoredRow } from "./define.ts";
import type { Maker } from "./messages.ts";
import { placeOf } from "./place.ts";
import { type Keep, Records, type SetLine } from "./records.ts";

/** An app's records as its own server code and the other apps of a place reach them. */
export type Kept = {
	readonly app: App;
	/** The app's things in this Pi. */
	things(): readonly ThingId[];
	/** The records of one of them. */
	of(thing: ThingId): Records;
};

/** The records of the app `name`: other apps ask whether it has a value now, and never wait for one. */
export const keptOf = (name: string) =>
	plugin(`wizards.${name}`).registry<Kept, Kept | undefined>("records", { version: 1 });

/** The text in a file, where it has any. */
export type TextOf = (name: string, bytes: Uint8Array) => Promise<string | undefined>;

/** What of an app runs on the server only. */
export type ServerParts = {
	/** Reads the text in the files people keep. */
	readonly textOf?: TextOf;
	readonly fetches?: Fetches;
	/** What the app does on its own, once a minute. */
	readonly minutely?: Minutely;
	/** More it serves or follows. */
	readonly also?: (host: FacetHost<PiRoamPrincipal>, store: AppStore) => void;
};

/** A file's bytes are kept in parts of so many, as base64 text. */
const PART = 768 * 1024;

const Row = map(union([str(), num(), nul()]));

export function appStore(maker: Maker, app: App) {
	const Things = maker.table("things", { version: 1, columns: { thing: ThingId }, key: ["thing"] });
	const Lines = maker.table("records", {
		version: 1,
		columns: {
			thing: ThingId,
			entity: str(),
			id: str(),
			made: str(),
			changed: str(),
			row: json(Row, { version: 1 }),
		},
		key: ["thing", "entity", "id"],
	});
	const Sets = maker.table("change-sets", {
		version: 1,
		columns: {
			thing: ThingId,
			seq: int(),
			id: str(),
			at: str(),
			who_kind: str(),
			who_id: str(),
			who_name: str(),
			action: opt(str()),
			undoable: bool(),
			undoes: opt(str()),
			undone_by: opt(str()),
		},
		key: ["thing", "seq"],
		indexes: { by_id: ["thing", "id", "seq"] },
	});
	const Changes = maker.table("changes", {
		version: 1,
		columns: {
			thing: ThingId,
			seq: int(),
			nr: int(),
			entity: str(),
			record: str(),
			root_entity: str(),
			root: str(),
			title: str(),
			before: opt(str()),
			after: opt(str()),
			was_locked: bool(),
		},
		key: ["thing", "seq", "nr"],
		indexes: { by_root: ["thing", "root", "root_entity", "seq", "nr"] },
	});
	const Counters = maker.table("counters", {
		version: 1,
		columns: { thing: ThingId, name: str(), value: int() },
		key: ["thing", "name"],
	});
	const Files = maker.table("files", {
		version: 1,
		columns: { thing: ThingId, id: str(), name: str(), mime: str(), size: int() },
		key: ["thing", "id"],
	});
	const Parts = maker.table("file-parts", {
		version: 1,
		columns: { thing: ThingId, file: str(), nr: int(), base64: str() },
		key: ["thing", "file", "nr"],
	});
	/** What happened with the records (`Tx.log`). */
	const Entries = maker.table("entries", {
		version: 1,
		columns: { thing: ThingId, id: str(), entry: str() },
		key: ["thing", "id"],
	});
	/** Which record an entry is about: `place` is when it happened and its id, for the order. */
	const About = maker.table("entries-about", {
		version: 1,
		columns: { thing: ThingId, record: str(), place: str(), entry: str() },
		key: ["thing", "record", "place"],
	});

	const Store = maker.local("store", {
		version: 1,
		params: {},
		members: {
			/** How often the records of each thing changed since the start. */
			revisions: map(int()),
			/** Whether a place of this Pi has the app now; an archived one does not count. */
			placed: method(obj({}), bool()),
			/** A thing of the app is made. */
			add: method(obj({ thing: ThingId }), nul()),
			/** A thing of the app is gone, with everything in it. */
			clear: method(obj({ thing: ThingId }), nul()),
		},
	});

	const serve = (host: FacetHost<PiRoamPrincipal>, { textOf, fetches }: ServerParts = {}): void => {
		const Own = keptOf(app.name);
		host.serve(Own, { compose: (table: readonly TableItem<Kept>[]) => table[0]?.value });
		host.serve(Store, (_params, self) => {
			const [things, lines, sets, changes, counters, files, parts, entries, about] = [
				self.table(Things),
				self.table(Lines),
				self.table(Sets),
				self.table(Changes),
				self.table(Counters),
				self.table(Files),
				self.table(Parts),
				self.table(Entries),
				self.table(About),
			];
			const all = BACKGROUND_CONTEXT;
			const known = new Set<ThingId>();
			const revisions = self.writable<Record<string, number>>({});
			const open = new Map<ThingId, Records>();

			const keepOf = (thing: ThingId): Keep => {
				/** The change sets with these numbers, in this order. */
				const setsAt = async (seqs: readonly number[]): Promise<SetLine[]> => {
					const found: SetLine[] = [];
					for (const seq of seqs) {
						const set = await sets.get({ thing, seq }, all);
						if (set === undefined) continue;
						const of = query(Changes).where((row) => and(eq(row.thing, thing), eq(row.seq, seq)));
						const lines = await listed(changes.rows(of, all));
						found.push({
							seq,
							id: set.id,
							at: set.at,
							who: { kind: set.who_kind as SetLine["who"]["kind"], id: set.who_id, name: set.who_name },
							action: set.action,
							undoable: set.undoable,
							undoes: set.undoes,
							undoneBy: set.undone_by,
							changes: lines.map((line) => ({
								entity: line.entity,
								record: line.record,
								root: { entity: line.root_entity, id: line.root },
								title: line.title,
								before: parsed(line.before),
								after: parsed(line.after),
								wasLocked: line.was_locked,
							})),
						});
					}
					return found;
				};
				const entryOf = async (id: string): Promise<Entry | undefined> => {
					const found = await entries.get({ thing, id }, all);
					return found === undefined ? undefined : (JSON.parse(found.entry) as Entry);
				};
				return {
					entry: entryOf,
					entries: async (record, limit, before) => {
						const of = query(About)
							.where((row) =>
								and(
									eq(row.thing, thing),
									eq(row.record, record),
									...(before === undefined ? [] : [lt(row.place, placeIn(before))]),
								),
							)
							.orderBy((row) => row.place, "desc");
						const found: Entry[] = [];
						for (const { entry } of (await about.page(of, limit, all)).items) found.push((await entryOf(entry))!);
						return found;
					},
					load: async () => {
						const [kept, named, counted, last] = await Promise.all([
							listed(
								lines.rows(
									query(Lines).where((row) => eq(row.thing, thing)),
									all,
								),
							),
							listed(
								files.rows(
									query(Files).where((row) => eq(row.thing, thing)),
									all,
								),
							),
							listed(
								counters.rows(
									query(Counters).where((row) => eq(row.thing, thing)),
									all,
								),
							),
							sets.page(
								query(Sets)
									.where((row) => eq(row.thing, thing))
									.orderBy((row) => row.seq, "desc"),
								1,
								all,
							),
						]);
						return {
							lines: kept.map(({ entity, made, changed, row }) => ({
								entity,
								made,
								changed,
								row: row as StoredRow,
							})),
							files: named.map(({ id, name, mime, size }): FileInfo => ({ id, name, mime, size })),
							counters: new Map(counted.map(({ name, value }) => [name, value])),
							last: last.items[0]?.seq ?? 0,
						};
					},
					save: async ({ put, gone, counters: counted, set, undone, log }) => {
						const were = await Promise.all(log.map(({ id }) => entryOf(id)));
						await self.tx((tx) => {
							for (const { entity, row, made, changed } of put)
								tx.put(lines, { thing, entity, id: row.id, made, changed, row });
							for (const { entity, id } of gone) tx.delete(lines, { thing, entity, id });
							for (const [name, value] of counted) tx.put(counters, { thing, name, value });
							if (set !== undefined) {
								tx.put(sets, {
									thing,
									seq: set.seq,
									id: set.id,
									at: set.at,
									who_kind: set.who.kind,
									who_id: set.who.id,
									who_name: set.who.name,
									undoable: set.undoable,
									...(set.action === undefined ? {} : { action: set.action }),
									...(set.undoes === undefined ? {} : { undoes: set.undoes }),
								});
								for (const [nr, change] of set.changes.entries())
									tx.put(changes, {
										thing,
										seq: set.seq,
										nr,
										entity: change.entity,
										record: change.record,
										root_entity: change.root.entity,
										root: change.root.id,
										title: change.title,
										was_locked: change.wasLocked,
										...(change.before === undefined ? {} : { before: JSON.stringify(change.before) }),
										...(change.after === undefined ? {} : { after: JSON.stringify(change.after) }),
									});
							}
							for (const [nr, entry] of log.entries()) {
								const { id } = entry;
								const was = were[nr];
								for (const record of was?.about ?? [])
									tx.delete(about, { thing, record, place: placeIn(was!) });
								for (const record of entry.about)
									tx.put(about, { thing, record, place: placeIn(entry), entry: id });
								tx.put(entries, { thing, id, entry: JSON.stringify(entry) });
							}
							if (undone !== undefined && set !== undefined)
								tx.update(sets, { thing, seq: undone }, { undone_by: set.id });
						}, all);
					},
					keepFile: async ({ id, name, mime, size }, bytes) => {
						await self.tx((tx) => {
							for (let nr = 0; nr * PART < bytes.length; nr++) {
								const base64 = Buffer.from(bytes.subarray(nr * PART, (nr + 1) * PART)).toString("base64");
								tx.put(parts, { thing, file: id, nr, base64 });
							}
							tx.put(files, { thing, id, name, mime, size });
						}, all);
					},
					bytesOf: async (file) => {
						const of = query(Parts).where((row) => and(eq(row.thing, thing), eq(row.file, file)));
						const pieces: Buffer[] = [];
						for await (const { base64 } of parts.rows(of, all)) pieces.push(Buffer.from(base64, "base64"));
						return new Uint8Array(Buffer.concat(pieces));
					},
					sets: async (limit, root) => {
						if (root === undefined) {
							const of = query(Sets)
								.where((row) => eq(row.thing, thing))
								.orderBy((row) => row.seq, "desc");
							return setsAt((await sets.page(of, limit, all)).items.map(({ seq }) => seq));
						}
						const of = query(Changes)
							.where((row) => and(eq(row.thing, thing), eq(row.root, root.id), eq(row.root_entity, root.entity)))
							.orderBy((row) => row.seq, "desc");
						const seqs = new Set<number>();
						for await (const { seq } of changes.rows(of, all)) {
							seqs.add(seq);
							if (seqs.size === limit) break;
						}
						return setsAt([...seqs]);
					},
					set: async (id) => {
						const of = query(Sets).where((row) => and(eq(row.thing, thing), eq(row.id, id)));
						const [found] = (await sets.page(of, 1, all)).items;
						return found === undefined ? undefined : (await setsAt([found.seq]))[0];
					},
				};
			};

			self.open(
				async (context) => {
					for await (const { thing } of things.rows(query(Things), context)) known.add(thing);
				},
				() => {},
			);
			const runtime = self.registry(ServerRuntime);
			self.contribute(Own, {
				app,
				things: () => [...known],
				of: (thing) => {
					let records = open.get(thing);
					if (records === undefined) {
						records = new Records(app, keepOf(thing), {
							changed: () => revisions.set({ ...revisions.value, [thing]: (revisions.value[thing] ?? 0) + 1 }),
							textOf,
							fetches,
						});
						open.set(thing, records);
					}
					return records;
				},
			});
			return {
				revisions: self.derive([revisions], ([now]) => now),
				placed: async (_args, context) => {
					for (const thing of known)
						if ((await placeOf(runtime.value.host, thing, context)) !== undefined) return true;
					return false;
				},
				add: async ({ thing }, context) => {
					await self.tx((tx) => tx.put(things, { thing }), context);
					known.add(thing);
					revisions.set({ ...revisions.value, [thing]: 0 });
					return null;
				},
				clear: async ({ thing }, context) => {
					await self.tx((tx) => {
						tx.deleteWhere(lines, (row) => eq(row.thing, thing));
						tx.deleteWhere(sets, (row) => eq(row.thing, thing));
						tx.deleteWhere(changes, (row) => eq(row.thing, thing));
						tx.deleteWhere(counters, (row) => eq(row.thing, thing));
						tx.deleteWhere(files, (row) => eq(row.thing, thing));
						tx.deleteWhere(parts, (row) => eq(row.thing, thing));
						tx.deleteWhere(entries, (row) => eq(row.thing, thing));
						tx.deleteWhere(about, (row) => eq(row.thing, thing));
						tx.delete(things, { thing });
					}, context);
					known.delete(thing);
					open.delete(thing);
					// Another value, not one less: whoever follows them is told.
					revisions.set({ ...revisions.value, [thing]: (revisions.value[thing] ?? 0) + 1 });
					return null;
				},
			};
		});
		// Held for the Pi's life: other apps read the records while no page shows this one.
		contribute(host, maker.id("held"), (self) => void self.get(Store, {}));
	};
	return { Store, serve };
}

export type AppStore = ReturnType<typeof appStore>;

async function listed<T>(rows: AsyncIterable<T>): Promise<T[]> {
	const list: T[] = [];
	for await (const row of rows) list.push(row);
	return list;
}

const parsed = (json: string | undefined): StoredRow | undefined =>
	json === undefined ? undefined : (JSON.parse(json) as StoredRow);

const placeIn = ({ at, id }: Pick<Entry, "at" | "id">) => `${at} ${id}`;
