// The offers app's kind and what its facets share.

import { appKind, approvalRequest, askEntry, recordMention } from "../../kit/kind.ts";
import { appMessages } from "../../kit/messages.ts";
import { singleKind } from "../../kit/single.ts";
import { appStart } from "../../kit/start.ts";
import { modelAnswer } from "../../kit/suggest.ts";
import { offersApp } from "./app.ts";
import { offersPlugin } from "./plugin.ts";

export const messages = appMessages(offersPlugin, offersApp);
export const OffersKind = appKind(offersPlugin, messages);
export const OffersView = offersPlugin.view("app");

/** What the kit makes the app's facets from. */
export const parts = {
	app: offersApp,
	kind: OffersKind,
	view: OffersView,
	messages,
	entry: askEntry(offersPlugin),
	mention: recordMention(offersPlugin),
	approval: approvalRequest(offersPlugin, messages),
	start: appStart(offersPlugin, OffersKind),
	answer: modelAnswer(offersPlugin),
	single: singleKind(offersPlugin, offersApp, messages),
};
