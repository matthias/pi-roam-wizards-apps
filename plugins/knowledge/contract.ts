// The knowledge app's kind and what its facets share.

import { appKind, approvalRequest, askEntry, recordMention } from "../../kit/kind.ts";
import { appMessages } from "../../kit/messages.ts";
import { singleKind } from "../../kit/single.ts";
import { appStart } from "../../kit/start.ts";
import { modelAnswer } from "../../kit/suggest.ts";
import { knowledgeApp } from "./app.ts";
import { knowledgePlugin } from "./plugin.ts";

export const messages = appMessages(knowledgePlugin, knowledgeApp);
export const KnowledgeKind = appKind(knowledgePlugin, messages);
export const KnowledgeView = knowledgePlugin.view("app");

/** What the kit makes the app's facets from. */
export const parts = {
	app: knowledgeApp,
	kind: KnowledgeKind,
	view: KnowledgeView,
	messages,
	entry: askEntry(knowledgePlugin),
	mention: recordMention(knowledgePlugin),
	approval: approvalRequest(knowledgePlugin, messages),
	start: appStart(knowledgePlugin, KnowledgeKind),
	answer: modelAnswer(knowledgePlugin),
	single: singleKind(knowledgePlugin, knowledgeApp, messages),
};
