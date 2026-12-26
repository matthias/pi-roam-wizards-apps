// The tasks app's kind and what its facets share.

import { appKind, approvalRequest, askEntry, recordMention } from "../../kit/kind.ts";
import { appMessages } from "../../kit/messages.ts";
import { singleKind } from "../../kit/single.ts";
import { appStart } from "../../kit/start.ts";
import { modelAnswer } from "../../kit/suggest.ts";
import { tasksApp } from "./app.ts";
import { tasksPlugin } from "./plugin.ts";

export const messages = appMessages(tasksPlugin, tasksApp);
export const TasksKind = appKind(tasksPlugin, messages);
export const TasksView = tasksPlugin.view("app");

/** What the kit makes the app's facets from. */
export const parts = {
	app: tasksApp,
	kind: TasksKind,
	view: TasksView,
	messages,
	entry: askEntry(tasksPlugin),
	mention: recordMention(tasksPlugin),
	approval: approvalRequest(tasksPlugin, messages),
	start: appStart(tasksPlugin, TasksKind),
	answer: modelAnswer(tasksPlugin),
	single: singleKind(tasksPlugin, tasksApp, messages),
};
