// The time app's kind and what its facets share.

import { appKind, approvalRequest, askEntry, recordMention } from "../../kit/kind.ts";
import { appMessages } from "../../kit/messages.ts";
import { appStart } from "../../kit/start.ts";
import { modelAnswer } from "../../kit/suggest.ts";
import { timeApp } from "./app.ts";
import { timePlugin } from "./plugin.ts";

export const messages = appMessages(timePlugin, timeApp);
export const TimeKind = appKind(timePlugin, messages);
export const TimeView = timePlugin.view("app");

/** What the kit makes the app's facets from. */
export const parts = {
	app: timeApp,
	kind: TimeKind,
	view: TimeView,
	messages,
	entry: askEntry(timePlugin),
	mention: recordMention(timePlugin),
	approval: approvalRequest(timePlugin, messages),
	start: appStart(timePlugin, TimeKind),
	answer: modelAnswer(timePlugin),
};
