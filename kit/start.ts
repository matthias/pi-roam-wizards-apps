// The way into an app: a page of Pi Roam's own that opens the app where it is, or adds it to a place first. It is all
// a person needs who installed this one app and nothing else.

import type { AppKind } from "./kind.ts";
import type { Maker } from "./messages.ts";

/** The kind of an organization's place, and the page that sets one up (`plugins/setup`). */
export const ORGANIZATION_PLACE = "wizards.setup.organization";
export const ORGANIZATION_START = "wizards.setup.organization";

export const appStart = (maker: Maker, kind: AppKind) => ({
	page: maker.app("start"),
	/** The app in every place of this Pi the person can reach. */
	placed: maker.selection("placed", {
		kinds: [kind],
		depth: "everything",
		sort: [],
	}),
});
export type AppStart = ReturnType<typeof appStart>;
