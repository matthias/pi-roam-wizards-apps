// The setup app's kind, the place of an organization, and what the facets share.

import { arr, editor, obj, opt, str } from "@earendil-works/pi-roam/v1";
import { appKind, approvalRequest, askEntry, recordMention } from "../../kit/kind.ts";
import { appMessages } from "../../kit/messages.ts";
import { appStart } from "../../kit/start.ts";
import { modelAnswer } from "../../kit/suggest.ts";
import { setupApp } from "./app.ts";
import { setupPlugin } from "./plugin.ts";

export const messages = appMessages(setupPlugin, setupApp);
export const SetupKind = appKind(setupPlugin, messages);
export const SetupView = setupPlugin.view("app");

/** What the kit makes the app's facets from. */
export const parts = {
	app: setupApp,
	kind: SetupKind,
	view: SetupView,
	messages,
	entry: askEntry(setupPlugin),
	mention: recordMention(setupPlugin),
	approval: approvalRequest(setupPlugin, messages),
	start: appStart(setupPlugin, SetupKind),
	answer: modelAnswer(setupPlugin),
};

export const organizationMessages = setupPlugin.messages(
	{
		en: {
			organization: "Organization",
			setUp: "Set up your organization",
			name: "Name",
			nameMissing: "Give the organization a name.",
			noOrganization: "There is no organization here yet, or none you have a role in.",
		},
		de: {
			organization: "Organisation",
			setUp: "Organisation einrichten",
			name: "Name",
			nameMissing: "Gib der Organisation einen Namen.",
			noOrganization: "Hier gibt es noch keine Organisation oder keine, in der du eine Rolle hast.",
		},
	},
	"organization",
);

/** The app that sets the first organization up and then leads to it. */
export const OrganizationApp = setupPlugin.app("organization");

/** An organization's place: its people, its chats and its apps. */
export const OrganizationPlace = setupPlugin.workspace("organization", {
	leaf: false,
	make: { atLeast: editor, for: "people" },
	/** The apps it starts with, by name; none said: all this Pi has. */
	input: obj({ apps: opt(arr(str())) }),
});
