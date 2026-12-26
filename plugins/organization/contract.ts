// The organization app's kind and what its facets share.

import { appKind, approvalRequest, askEntry, recordMention } from "../../kit/kind.ts";
import { appMessages } from "../../kit/messages.ts";
import { singleKind } from "../../kit/single.ts";
import { appStart } from "../../kit/start.ts";
import { modelAnswer } from "../../kit/suggest.ts";
import { organizationApp } from "./app.ts";
import { organizationPlugin } from "./plugin.ts";

export const messages = appMessages(organizationPlugin, organizationApp);
export const OrganizationKind = appKind(organizationPlugin, messages);
export const OrganizationView = organizationPlugin.view("app");

/** What the kit makes the app's facets from. */
export const parts = {
	app: organizationApp,
	kind: OrganizationKind,
	view: OrganizationView,
	messages,
	entry: askEntry(organizationPlugin),
	mention: recordMention(organizationPlugin),
	approval: approvalRequest(organizationPlugin, messages),
	start: appStart(organizationPlugin, OrganizationKind),
	answer: modelAnswer(organizationPlugin),
	single: singleKind(organizationPlugin, organizationApp, messages),
};
