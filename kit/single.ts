// One record as a thing of its own: it has an address, a name in the place's lists and roles of its own, so one offer
// can be shared without the others. The app keeps the record; its thing only leads to it, and is made, renamed and
// removed with it (`single-server.ts`).

import { type IdOf, int, method, nul, obj, opt, participant, str, union, viewer } from "@earendil-works/pi-roam/v1";
import type { App } from "./define.ts";
import type { AppMessages, Maker } from "./messages.ts";
import { RecordPage, Row } from "./shapes.ts";

/** Records of the entity people name with `@` are things; an app without one has none. */
export function singleKind(maker: Maker, app: App, messages: AppMessages) {
	const entity = app.mention;
	if (entity === undefined) throw new Error(`wizards: ${app.name} has no records people name`);
	return maker.thing(entity, {
		version: 1,
		// Without `make` only the app makes them. One place's records come down to the places below as the app does.
		input: obj({}),
		state: {
			/** Rises with every change of the app's records: a page reads again. */
			revision: int(),
		},
		methods: {
			/** The record with its parts and its history; what else points at it stays with the app. */
			record: method(obj({}), union([RecordPage, nul()])),
			drawn: method(obj({}), union([obj({ html: str(), css: str(), name: str() }), nul()])),
			/** The document as a PDF, in base64. */
			pdf: method(obj({}), obj({ name: str(), base64: str() })),
			/** Sets fields of the record; `was`: the values they were changed from. */
			change: method(obj({ set: Row, was: opt(Row) }), nul()),
		},
		ticks: {
			read: {
				label: messages.message("tickRead"),
				gives: ["revision", "record", "drawn", "pdf"],
				atLeast: viewer,
			},
			write: { label: messages.message("tickWrite"), gives: ["read", "change"], atLeast: participant },
		},
	});
}

export type SingleKind = ReturnType<typeof singleKind>;
export type SingleThing = IdOf<SingleKind>;
