// What an app suggests to hand over to an agent: worked out by the model for the record as it is, by the app's own skill
// for such work (`Entity.suggests`) and by what the person asked before. This file is what its sides share.

import { arr, method, obj, oneOf, Session, SessionId, type Static, str } from "@earendil-works/pi-roam/v1";
import type { Maker } from "./messages.ts";

/** More would be a list to read. */
export const SUGGESTED_MAX = 2;
export const SUGGESTION_MAX = 160;

/** How a prompt came about: a suggestion the person took, their own words, or a suggestion they passed over for those. */
export const How = oneOf("taken", "own", "passed");
export type How = Static<typeof How>;

/** What a person asked before, for their eyes only. */
export const Asked = obj({ id: str({ max: 120 }), at: str(), text: str(), how: How });
export type Asked = Static<typeof Asked>;
export const AskedList = arr(Asked);

/**
 * One answer of the model a chat works with, asked by the server on the chat's worker, where models are reached. It is
 * not said in the chat: nobody reads it there, and the chat's agent doesn't know of it. What it costs counts there.
 */
export const modelAnswer = (maker: Maker) =>
	maker.remote("model-answer", {
		version: 1,
		params: { session: SessionId },
		hostAddress: ({ session }) => Session({ session }),
		admission: obj({}),
		methods: {
			/** The model's words; empty when no model answers. */
			answer: method(obj({ rules: str(), question: str() }), str()),
		},
	});
export type ModelAnswer = ReturnType<typeof modelAnswer>;
