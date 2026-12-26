// The projects app's kind and what its facets share.

import { appKind, approvalRequest, askEntry, recordMention } from "../../kit/kind.ts";
import { appMessages } from "../../kit/messages.ts";
import { singleKind } from "../../kit/single.ts";
import { appStart } from "../../kit/start.ts";
import { modelAnswer } from "../../kit/suggest.ts";
import { projectsApp } from "./app.ts";
import { projectsPlugin } from "./plugin.ts";

export const messages = appMessages(projectsPlugin, projectsApp);
export const ProjectsKind = appKind(projectsPlugin, messages);
export const ProjectsView = projectsPlugin.view("app");
/** What a project of Pi opens with. */
export const OverviewView = projectsPlugin.view("overview");

/** What the kit makes the app's facets from. */
export const parts = {
	app: projectsApp,
	kind: ProjectsKind,
	view: ProjectsView,
	messages,
	entry: askEntry(projectsPlugin),
	mention: recordMention(projectsPlugin),
	approval: approvalRequest(projectsPlugin, messages),
	start: appStart(projectsPlugin, ProjectsKind),
	answer: modelAnswer(projectsPlugin),
	single: singleKind(projectsPlugin, projectsApp, messages),
};
