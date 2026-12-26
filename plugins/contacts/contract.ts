// The contacts app's kind and what its facets share.

import { appKind, approvalRequest, askEntry, recordMention } from "../../kit/kind.ts";
import { appMessages } from "../../kit/messages.ts";
import { singleKind } from "../../kit/single.ts";
import { appStart } from "../../kit/start.ts";
import { modelAnswer } from "../../kit/suggest.ts";
import { contactsApp } from "./app.ts";
import { contactsPlugin } from "./plugin.ts";

export const messages = appMessages(contactsPlugin, contactsApp);
export const ContactsKind = appKind(contactsPlugin, messages);
export const ContactsView = contactsPlugin.view("app");

/** What the kit makes the app's facets from. */
export const parts = {
	app: contactsApp,
	kind: ContactsKind,
	view: ContactsView,
	messages,
	entry: askEntry(contactsPlugin),
	mention: recordMention(contactsPlugin),
	approval: approvalRequest(contactsPlugin, messages),
	start: appStart(contactsPlugin, ContactsKind),
	answer: modelAnswer(contactsPlugin),
	single: singleKind(contactsPlugin, contactsApp, messages),
};
