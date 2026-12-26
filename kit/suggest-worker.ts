// Asks the model a chat works with, beside the chat (`modelAnswer`). Models are reached from a task of the harness, so
// the question is one: in the background, so it never holds up the chat or shows as its work.

import {
	allow,
	constant,
	deny,
	type FacetHost,
	type FacetSelf,
	type PiRoamPrincipal,
	until,
} from "@earendil-works/pi-roam/v1";
import { conversationId, type ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { defineExtension, defineTask, recordUsage } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import type { ModelAnswer } from "./suggest.ts";

const ANSWER_MS = 30_000;
/** Room for a model that thinks first; the answer itself is short. */
const TOKENS_MAX = 2_000;

type Question = { readonly rules: string; readonly question: string; readonly model: ModelChoice };

export function answersFromModel(host: FacetHost<PiRoamPrincipal>, self: FacetSelf, Answer: ModelAnswer) {
	/** Questions under way and their answers: in memory alone, the session's store never holds what was asked. */
	const questions = new Map<string, Question>();
	const answers = new Map<string, string>();

	const Ask = defineTask<string, { phase: "ask" }, null>({
		name: Answer.name,
		version: 1,
		initial: () => ({ phase: "ask" }),
		phases: {
			ask: async ({ input: key }, runtime, context) => {
				const asked = questions.get(key);
				const model = asked && runtime.models.getModel(asked.model.provider, asked.model.model);
				const message =
					asked &&
					model &&
					(await runtime.models.completeSimple(
						model,
						{
							systemPrompt: asked.rules,
							messages: [{ role: "user", content: asked.question, timestamp: runtime.now() }],
						},
						{ maxTokens: TOKENS_MAX, signal: AbortSignal.any([runtime.signal, AbortSignal.timeout(ANSWER_MS)]) },
					));
				if (message?.stopReason === "stop")
					answers.set(key, message.content.map((part) => (part.type === "text" ? part.text : "")).join(""));
				await runtime.commit(async (tx) => {
					if (message)
						await recordUsage(
							tx,
							runtime.conversationId,
							"models",
							`${message.provider}/${message.model}`,
							message.usage,
						);
					return { status: "terminal", outcome: { status: "completed", result: null } };
				}, context);
			},
		},
		abort: (_task, runtime, context) =>
			runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
	});
	self.contribute(HarnessPlugins, [defineExtension({ name: Answer.name, tasks: [Ask] })]);

	host.serve(
		Answer,
		(_params, _principal, _admitted, object) => {
			const harness = object.registry(SessionHarness);
			const settings = object.registry(SessionSettings);
			return {
				answer: async ({ rules, question }, ctx) => {
					const open = (await until(harness, (now) => now !== undefined, ctx))!;
					const known = await until(settings, (now) => now !== undefined, ctx);
					if (!known?.known || known.ended || open.closing) return "";
					await open.ready(ctx);
					const model = known.conversations.get(known.main)?.model ?? known.model;
					const main = await open.durable.conversation(conversationId(known.main), ctx);
					if (!model || main === undefined) return "";
					const key = crypto.randomUUID();
					questions.set(key, { rules, question, model });
					try {
						const task = await main.commit(
							(tx) =>
								tx.createTask(Ask, key, {
									ownership: { kind: "conversation" },
									background: true,
									abandonOnRestart: true,
								}),
							ctx,
						);
						open.durable.resume();
						await open.durable.waitForTask(task, ctx);
						return answers.get(key) ?? "";
					} finally {
						questions.delete(key);
						answers.delete(key);
					}
				},
			};
		},
		{
			// The server decided whom it asks for.
			admit: (_params, principal) =>
				constant(principal.kind === "server" ? allow({}) : deny("wizards: the server alone asks a chat's model")),
		},
	);
}
