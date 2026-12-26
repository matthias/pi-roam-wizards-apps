// An app as a thing people put into a place, once per place, with records of its own: whoever has a role there reads and
// changes them through it.

import {
	arr,
	bool,
	editor,
	type IdOf,
	int,
	map,
	method,
	nul,
	obj,
	oneOf,
	opt,
	participant,
	SessionId,
	type Static,
	str,
	ThingId,
	union,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { defineMentionType } from "@earendil-works/pi-roam/v1/mentions";
import type { AppMessages, Maker } from "./messages.ts";
import { ChangeSet, Found, Query, RecordId, RecordPage, Row, Wanted } from "./shapes.ts";
import { AskedList, SUGGESTED_MAX, SUGGESTION_MAX } from "./suggest.ts";

const Name = str({ min: 1, max: 60 });
const Suggestion = str({ min: 1, max: SUGGESTION_MAX });
export const At = obj({ entity: Name, id: RecordId });

/** What a person points at: a record, or one field of it. */
export const Pointed = obj({ entity: Name, id: RecordId, field: opt(Name) });

export const Ask = obj({
	session: SessionId,
	/** Nothing pointed at: the app as a whole. */
	at: arr(Pointed, { max: 50 }),
	/** The words marked on the page. */
	passage: opt(str({ min: 1, max: 2_000 })),
	text: str({ min: 1, max: 4_000 }),
	/** A retried send with the same id is placed once. */
	requestId: str({ min: 1, max: 100 }),
	/** The suggestions the person had before them. */
	offered: opt(arr(Suggestion, { max: SUGGESTED_MAX })),
});

/** A kept file has at most 10 MB, and is sent in pieces of so many bytes (`uploads.ts`). */
export const FILE_MAX = 10 * 1024 * 1024;
export const PIECE = 512 * 1024;
const Kept = obj({ name: str(), mime: str(), base64: str() });
const Piece = obj({
	name: str({ min: 1, max: 200 }),
	mime: str({ max: 200 }),
	upload: str({ min: 1, max: 40 }),
	size: int({ min: 0, max: FILE_MAX }),
	from: int({ min: 0, max: FILE_MAX }),
	base64: str({ max: PIECE * 2 }),
});

export const Changed = obj({ set: str(), ids: arr(RecordId) });
export const Acted = obj({ set: str(), entity: str(), id: str(), note: opt(str()) });

/** What a person's prompt on something selected looks like in the chat. */
export type AskData = {
	readonly app: string;
	readonly text: string;
	readonly passage?: string;
	readonly at: { entity: string; id: string; title: string; label: string; value: string }[];
};

export function appKind(maker: Maker, messages: AppMessages) {
	return maker.thing("app", {
		version: 1,
		make: { atLeast: editor },
		// One per place: what it holds is what the other apps there mean by it.
		override: true,
		/** `first`: only when no other place of this Pi has one. An agent asks for that: see `make` in `worker.ts`. */
		input: obj({ first: opt(bool()) }),
		state: {
			/** Rises with every change: a page reads again. */
			revision: int(),
		},
		methods: {
			/** The last changes to the app's records, the newest first. */
			recent: method(obj({}), arr(ChangeSet)),
			find: method(Query, Found),
			record: method(At, union([RecordPage, nul()])),
			/** The thing of one record (`single.ts`), to share it alone. */
			single: method(obj({ id: RecordId }), union([ThingId, nul()])),
			drawn: method(At, union([obj({ html: str(), css: str(), name: str() }), nul()])),
			/** The document as a PDF, in base64. */
			pdf: method(At, obj({ name: str(), base64: str() })),
			change: method(obj({ changes: arr(Wanted, { min: 1, max: 200 }) }), Changed),
			act: method(obj({ action: Name, id: opt(RecordId), input: opt(Row) }), Acted),
			undo: method(obj({ set: str({ max: 40 }) }), obj({ set: str() })),
			/** What the app itself works out, as JSON. */
			look: method(obj({ look: Name, input: opt(Row) }), str()),
			/** The file a record's field names. */
			file: method(obj({ entity: Name, id: RecordId, field: Name }), Kept),
			/** Keeps a file for a record to name. Its last piece answers its id and the text in it, where it has any. */
			keep: method(Piece, obj({ id: opt(str()), text: opt(str()) })),
			/** Sends the calling person's prompt on what they point at to the agent of a session. */
			ask: method(Ask, nul()),
			/** What the calling person could hand over for a record, from the model of a session they may write in. */
			suggest: method(
				obj({ session: SessionId, entity: Name, id: RecordId, language: oneOf("en", "de") }),
				arr(Suggestion),
			),
			/** What the calling person asked before, which their suggestions follow. */
			asked: method(obj({}), AskedList),
			forget: method(obj({ id: str({ max: 120 }) }), nul()),
		},
		ticks: {
			read: {
				label: messages.message("tickRead"),
				gives: [
					"recent",
					"revision",
					"find",
					"record",
					"single",
					"drawn",
					"pdf",
					"look",
					"file",
					"ask",
					"suggest",
					"asked",
					"forget",
				],
				atLeast: viewer,
			},
			// A Participant's: whoever may write to the agents changes records through them anyway.
			write: {
				label: messages.message("tickWrite"),
				gives: ["read", "change", "act", "undo", "keep"],
				atLeast: participant,
			},
		},
	});
}

export type AppKind = ReturnType<typeof appKind>;
export type AppThing = IdOf<AppKind>;

/** What a person is asked to approve, in one language. */
const Asked = obj({ action: str({ max: 200 }), record: str({ max: 500 }), facts: map(str({ max: 500 })) });
export const Approval = obj({ en: Asked, de: Asked });
export type Approval = Static<typeof Approval>;

/** An agent's question before an action that leaves the organization or can't be taken back. */
export function approvalRequest(maker: Maker, messages: AppMessages) {
	return maker.request("approval", {
		version: 1,
		input: Approval,
		answer: obj({ allow: bool() }),
		answeredBy: { atLeast: editor },
		raisedBy: "agents",
		workerRaise: true,
		notice: false,
		title: messages.message("approval"),
		describe: ({ en: { action, record } }) => `${action}: ${record}`,
		waiting: "Waiting for a person to approve this",
	});
}
export type ApprovalRequest = ReturnType<typeof approvalRequest>;

/** The chat entry of a prompt on something selected. */
export const askEntry = (maker: Maker) => maker.entry<AskData>("ask");
export type AskEntry = ReturnType<typeof askEntry>;

/** What `@` a record names: the record, and the app it was found in. */
const RecordSubject = obj({ workspace: WorkspaceId, thing: ThingId, entity: Name, id: RecordId });
export type RecordSubject = Static<typeof RecordSubject>;
export const recordMention = (maker: Maker) => defineMentionType(maker.id("record"), RecordSubject);
export type RecordMention = ReturnType<typeof recordMention>;
