// The invoices app's kind and what its facets share.

import { appKind, approvalRequest, askEntry, recordMention } from "../../kit/kind.ts";
import { appMessages } from "../../kit/messages.ts";
import { singleKind } from "../../kit/single.ts";
import { appStart } from "../../kit/start.ts";
import { modelAnswer } from "../../kit/suggest.ts";
import { invoicesApp } from "./app.ts";
import { invoicesPlugin } from "./plugin.ts";

export const messages = appMessages(invoicesPlugin, invoicesApp);
export const InvoicesKind = appKind(invoicesPlugin, messages);
export const InvoicesView = invoicesPlugin.view("app");

/** What the kit makes the app's facets from. */
export const parts = {
	app: invoicesApp,
	kind: InvoicesKind,
	view: InvoicesView,
	messages,
	entry: askEntry(invoicesPlugin),
	mention: recordMention(invoicesPlugin),
	approval: approvalRequest(invoicesPlugin, messages),
	start: appStart(invoicesPlugin, InvoicesKind),
	answer: modelAnswer(invoicesPlugin),
	single: singleKind(invoicesPlugin, invoicesApp, messages),
};
