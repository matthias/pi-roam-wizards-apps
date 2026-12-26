// An app's records as the pages reach them: through the thing they are shown for, as the person looking.

import type { Entity, Plain, PlainRow } from "../../kit/define.ts";
import type { ChangeSet, Found, Query, RecordPage, Wanted } from "../../kit/shapes.ts";
import type { Asked } from "../../kit/suggest.ts";

export interface Records {
	/** The app the pages belong to. */
	readonly app: string;
	find(query: Query, signal?: AbortSignal): Promise<Found>;
	record(entity: string, id: string, signal?: AbortSignal): Promise<RecordPage | null>;
	change(changes: Wanted[]): Promise<{ set: string; ids: string[] }>;
	act(
		action: string,
		id?: string,
		input?: Record<string, Plain>,
	): Promise<{ set: string; entity: string; id: string }>;
	undo(set: string): Promise<void>;
	recent(signal?: AbortSignal): Promise<ChangeSet[]>;
	/** What the person looking asked before, which their suggestions follow. */
	asked(signal?: AbortSignal): Promise<readonly Asked[]>;
	forget(id: string): Promise<void>;
	/** What the app itself works out (`App.looks`). */
	look<T>(look: string, input?: Record<string, Plain>, signal?: AbortSignal): Promise<T>;
	/** The file a record's field names. */
	file(entity: string, id: string, field: string, signal?: AbortSignal): Promise<File>;
	/** Keeps a file for a record to name: its id, and the text in it where it has any. */
	keep(file: File): Promise<{ id: string; text?: string | undefined }>;
	pdf(entity: string, id: string): Promise<{ name: string; blob: Blob }>;
	/** Whether the person may change anything here. */
	readonly writes: boolean;
}

/** The person looking, by their id in Pi Roam. */
export type Me = { readonly id: string; readonly name: string };

let shown: Records | undefined;
let beside: readonly Records[] = [];
let looking: Me | undefined;
let place: Place = { apps: new Set(), people: [] };

/** What is around the app: the apps of the same place the person may open, and the people who have a role there. */
export type Place = { readonly apps: ReadonlySet<string>; readonly people: readonly Me[] };

/** `held` are the other apps of the same place that the pages change too, each through its own thing. */
export function setRecords(records: Records, held: readonly Records[], me: Me | undefined, around: Place): void {
	shown = records;
	beside = held;
	looking = me;
	place = around;
}

/** Whether the app `name` is in this place, open to the person looking. */
export const isThere = (name: string): boolean => records().app === name || place.apps.has(name);

/** Who signs in to this Pi and has a role in this place. */
export const people = (): readonly Me[] => place.people;

export const me = (): Me | undefined => looking;

export function records(): Records {
	if (shown === undefined) throw new Error("wizards: no app is shown");
	return shown;
}

/** The app `name` as these pages change it: the one shown, or one beside it; none: they may only read it. */
export const recordsOf = (name: string): Records | undefined => {
	const own = records();
	return own.app === name ? own : beside.find(({ app }) => app === name);
};

/** Where the records of `<app>.<entity>` are read, and by which name there. */
export function reach(entity: string): { readonly from: Records; readonly name: string } {
	const [app = "", name] = entity.split(".");
	if (name === undefined) return { from: records(), name: entity };
	const from = recordsOf(app);
	return from === undefined ? { from: records(), name: entity } : { from, name };
}

/** The app `name` for a write, refused where the person has no such app in this place. */
export function writable(name: string): Records {
	const found = recordsOf(name);
	if (found?.writes !== true) throw new Error(`wizards: "${name}" can't be changed here`);
	return found;
}

/** The one record of an entity there is one of. */
export const ONLY = "only";

export async function rowOf(entity: string, id: string, signal?: AbortSignal): Promise<PlainRow> {
	const { from, name } = reach(entity);
	const page = await from.record(name, id, signal);
	if (page === null) throw new Error(`There is no ${entity} "${id}" any more.`);
	return page.row as PlainRow;
}

/** All records of an entity a query finds, however many. */
export async function allOf(query: Omit<Query, "limit" | "offset">, signal?: AbortSignal): Promise<PlainRow[]> {
	const rows: PlainRow[] = [];
	const { from, name } = reach(query.entity);
	for (;;) {
		const found = await from.find({ ...query, entity: name, limit: 200, offset: rows.length }, signal);
		rows.push(...(found.rows as PlainRow[]));
		if (found.rows.length === 0 || rows.length >= found.total) return rows;
	}
}

/** The changes that make a stored list `next`: only what differs, so another person's edit elsewhere stays. */
export function listChanges(entity: string, now: readonly PlainRow[], next: readonly PlainRow[]): Wanted[] {
	const before = new Map(now.map((row) => [row.id, row]));
	const after = new Set(next.map(({ id }) => id));
	const changes: Wanted[] = now.filter(({ id }) => !after.has(id)).map(({ id }) => ({ entity, id, remove: true }));
	for (const { id, ...values } of next) {
		const row = before.get(id);
		const set = Object.fromEntries(
			Object.entries(values).filter(
				([field, value]) => value !== undefined && (row?.[field] ?? null) !== (value ?? null),
			),
		);
		if (row === undefined) changes.push({ entity, as: id, set });
		else if (Object.keys(set).length > 0) changes.push({ entity, id, set });
	}
	return changes;
}

/** What of `patch` a person sets: pages send whole records back, with what the app itself counts and stamps. */
export function settable(entity: Entity, patch: object): Record<string, Plain> {
	return Object.fromEntries(
		Object.entries(patch).filter(([name, value]) => {
			const field = entity.fields[name];
			return field !== undefined && field.by !== "app" && value !== undefined;
		}),
	) as Record<string, Plain>;
}

/** What `set` holds that `row` doesn't: an empty text is no value. */
export const differing = (row: Readonly<Record<string, unknown>>, set: Readonly<Record<string, Plain>>) =>
	Object.fromEntries(
		Object.entries(set).filter(([field, value]) => (row[field] ?? null) !== (value === "" ? null : value)),
	) as Record<string, Plain>;

/** `value` with at most `places` decimals, as the records keep it. */
export const rounded = (value: unknown, places: number): number => {
	const number = Number(value);
	return Number.isFinite(number) ? Number(number.toFixed(places)) : 0;
};
