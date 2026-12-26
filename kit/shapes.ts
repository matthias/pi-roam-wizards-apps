// What crosses between the database, the agents' tools and the pages: the schemas of a query, a change, a record and
// its history.

import { arr, bool, int, map, nul, num, obj, oneOf, opt, type Static, str, union } from "@earendil-works/pi-roam/v1";

const NameText = str({ min: 1, max: 60 });
export const RecordId = str({ min: 1, max: 40 });

export const Value = union([str({ max: 1_000_000 }), num(), bool(), nul()]);
export const Row = map(Value);

export const Filter = obj({
	field: NameText,
	is: oneOf("equal", "not", "below", "above", "at most", "at least", "empty", "set", "has"),
	value: opt(Value),
});

/** What a list asks for. */
export const Query = obj({
	entity: NameText,
	search: opt(str({ max: 200 })),
	filter: opt(arr(Filter, { max: 20 })),
	sort: opt(obj({ field: NameText, down: opt(bool()) })),
	limit: opt(int({ min: 1, max: 200 })),
	offset: opt(int({ min: 0 })),
});
export type Query = Static<typeof Query>;

export const Found = obj({
	rows: arr(Row),
	total: int(),
	sums: map(num()),
	/** Why another app's records are none here. */
	missing: opt(str()),
});
export type Found = Static<typeof Found>;

/** One record to make (no id), change, or delete. */
export const Wanted = obj({
	entity: NameText,
	id: opt(RecordId),
	/** A new record's id, when the writer already calls it something. */
	as: opt(RecordId),
	set: opt(Row),
	/** The values the change was made from: refused when one is another by now. */
	was: opt(Row),
	remove: opt(bool()),
});
export type Wanted = Static<typeof Wanted>;

export const ChangeSet = obj({
	id: str(),
	at: str(),
	who: str(),
	whoKind: oneOf("person", "agent", "server"),
	action: opt(str()),
	/** The change set it took back. */
	undoes: opt(str()),
	undoable: bool(),
	changes: arr(
		obj({
			entity: str(),
			id: str(),
			/** The record it belongs to: itself, or its parent's. */
			root: str(),
			title: str(),
			kind: oneOf("made", "changed", "deleted"),
			fields: arr(str()),
			/** The changed fields of a changed record, long texts left out. */
			before: opt(Row),
			after: opt(Row),
		}),
	),
});
export type ChangeSet = Static<typeof ChangeSet>;

/** The records pointing at a record: its parts (an offer's lines), or others of the app (an organization's people). */
export const Child = obj({ entity: str(), part: bool(), rows: arr(Row) });
export type Child = Static<typeof Child>;

export const RecordPage = obj({
	row: Row,
	/** Why nobody may change it any more. */
	locked: opt(str()),
	children: arr(Child),
	history: arr(ChangeSet),
	document: bool(),
});
export type RecordPage = Static<typeof RecordPage>;
