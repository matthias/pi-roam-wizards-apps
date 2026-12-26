// An app on the server: its records kept in its own tables, and its kind served over them. Roles are checked by Pi Roam
// before a member is reached; what a member does as whom, and what it sees of the other apps, is here.

import {
	agentTool,
	type Ctx,
	callerKeyOf,
	defineFacet,
	forbidden,
	invalid,
	type PiRoamPrincipal,
	until,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import {
	callerKey,
	Gives,
	ServerRuntime,
	SessionAccess,
	serveRequestTypes,
	serveSelections,
	thingServer,
} from "@earendil-works/pi-roam/v1/server";
import { SAID_MAX, SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { reaching } from "./call.ts";
import { eachMinute } from "./clock.ts";
import { type App, Refused } from "./define.ts";
import { say, shownValue } from "./format.ts";
import { insideOnly } from "./inside.ts";
import type { AppKind, ApprovalRequest, AskData, AskEntry } from "./kind.ts";
import type { AppMessages, Maker } from "./messages.ts";
import { printed } from "./pdf.ts";
import type { Call, Records } from "./records.ts";
import type { SingleKind } from "./single.ts";
import { singles } from "./single-server.ts";
import type { AppStart } from "./start.ts";
import { appStore, keptOf, type ServerParts } from "./store.ts";
import type { ModelAnswer } from "./suggest.ts";
import { askedBefore, askedOf, askModel, Suggestions } from "./suggest-server.ts";
import { Uploads } from "./uploads.ts";

export type AppParts = {
	readonly app: App;
	readonly kind: AppKind;
	readonly messages: AppMessages;
	readonly entry: AskEntry;
	readonly approval: ApprovalRequest;
	readonly start: AppStart;
	readonly single?: SingleKind;
	/** Where the model is asked, for an app whose records have `suggests`. */
	readonly answer?: ModelAnswer;
};

const ELSEWHERE = (app: string) =>
	`${app} is already in another place of this Pi, which this chat can't reach. Nothing was made. Tell the person: ` +
	`open a chat in the place that has ${app} and ask there. To have a second ${app} here, with records of its own, ` +
	"they add it themselves with New.";

export function appServer(
	maker: Maker,
	{ app, kind, messages, entry, approval, start, single, answer }: AppParts,
	own?: ServerParts,
) {
	const store = appStore(maker, app);
	const each = single === undefined ? undefined : singles(maker, app, single, store, messages);
	const before = answer === undefined ? undefined : askedBefore(maker);
	const suggestions = new Suggestions(app);
	return defineFacet((host, self) => {
		store.serve(host, own);
		before?.serve(host);
		each?.serve(host);
		own?.also?.(host, store);
		if (own?.minutely !== undefined) eachMinute(host, maker, app.name, own.minutely);
		serveRequestTypes(self, [approval]);
		serveSelections(host, [start.placed]);
		thingServer(host, kind, {
			making: async ({ thing, input }, ctx) => {
				const kept = await ctx.get(store.Store, {});
				// Agents can't see other places: a second app there would hide what they write from the first one's people.
				if (input.first === true && (await kept.placed({}, ctx))) throw invalid("args", ELSEWHERE(app.label.en));
				await kept.add({ thing }, ctx);
			},
			deleted: async (thing, ctx) => {
				await (await ctx.get(store.Store, {})).clear({ thing }, ctx);
				if (before !== undefined) await (await ctx.get(before.Before, {})).clear({ thing }, ctx);
			},
			implement: ({ workspace, thing, caller, self }) => {
				const kept = self.registry(keptOf(app.name));
				const { revisions } = self.get(store.Store, {});
				const gives = self.get(Gives, { workspace, callerKey: callerKeyOf(caller) });
				const things = each === undefined ? undefined : self.get(each.Singles, {});
				const uploads = new Uploads();
				const runtime = self.registry(ServerRuntime);
				const revision = self.derive([revisions], ([of]) => of[thing] ?? 0);
				/** What the caller may do with a thing here. */
				const ticksOn = async (one: string, ctx: Ctx<PiRoamPrincipal>): Promise<readonly string[]> =>
					caller.kind === "server"
						? ["read", "write"]
						: ((await until(gives.answers, () => true, ctx))[one]?.ticks ?? []);

				const as =
					(tick: "read" | "write") =>
					async <T>(ctx: Ctx<PiRoamPrincipal>, fn: (records: Records, call: Call) => Promise<T>): Promise<T> => {
						const { host } = runtime.value;
						await insideOnly({ host, app: thing, caller, tick, messages }, ctx);
						return reaching(
							{ host, app: thing, records: kept.value!.of(thing), caller, ticksOn, messages },
							ctx,
							fn,
						);
					};
				const [on, writing] = [as("read"), as("write")];

				return {
					revision: () => revision,
					recent: (_args, ctx) => on(ctx, (records) => records.recent()),
					find: (query, ctx) => on(ctx, (records, call) => records.find(call, query)),
					record: ({ entity, id }, ctx) => on(ctx, (records, call) => records.record(call, entity, id)),
					single: ({ id }, ctx) => on(ctx, async () => (await things?.of({ app: thing, id }, ctx)) ?? null),
					drawn: ({ entity, id }, ctx) => on(ctx, (records, call) => records.document(call, entity, id)),
					pdf: async ({ entity, id }, ctx) => {
						const drawn = await on(ctx, (records, call) => records.document(call, entity, id));
						if (drawn === null) throw invalid("args", "wizards: this record is no document");
						return { name: `${drawn.name}.pdf`, base64: (await printed(drawn, ctx)).toString("base64") };
					},
					look: async ({ look, input }, ctx) =>
						JSON.stringify(await on(ctx, (records, call) => records.look(call, look, input ?? {}))),
					file: async ({ entity, id, field }, ctx) => {
						const file = await on(ctx, (records, call) => records.file(call, entity, id, field));
						if (file === null) throw invalid("args", "wizards: there is no file");
						const { name, mime, bytes } = file;
						return { name, mime, base64: Buffer.from(bytes).toString("base64") };
					},
					keep: ({ name, mime, base64, ...piece }, ctx) =>
						writing(ctx, async (records) => {
							const bytes = uploads.add({ ...piece, bytes: Buffer.from(base64, "base64") });
							return bytes === undefined ? {} : records.keep({ name, mime, bytes });
						}),
					change: async ({ changes }, ctx) => {
						const { set, ids } = await writing(ctx, (records, call) => records.change(call, changes));
						return { set, ids: [...ids] };
					},
					act: (args, ctx) =>
						writing(ctx, async (records, call) => {
							const { reads } = records.action(args.action);
							if (reads !== undefined && (await call.near.app(reads, true)) === undefined)
								throw new Refused(`This needs the app "${reads}" in this place, and Read on it.`);
							return records.act(call, args);
						}),
					undo: ({ set }, ctx) => writing(ctx, (records, call) => records.undo(call, set)),
					suggest: async ({ session, entity, id, language }, ctx) => {
						const { person } = personOf(ctx);
						if (before === undefined || answer === undefined) return [];
						const access = await ctx.get(SessionAccess, { session, callerKey: callerKey(ctx.principal!) });
						try {
							if (!sends(await until(access.answer, (now) => now !== undefined, ctx)))
								throw mayNotSend(messages);
						} finally {
							access.release();
						}
						const asked = await (await ctx.get(before.Before, {})).of({ thing, person }, ctx);
						return on(ctx, async (records, call) => {
							const page = await records.record(call, entity, id);
							if (page === null) return [];
							const wanted = {
								thing,
								person,
								entity,
								id,
								language,
								today: new Date().toISOString().slice(0, 10),
							};
							const model = askModel(runtime.value.host, answer, session, ctx);
							return [...(await suggestions.of(wanted, page, call, asked, model))];
						});
					},
					asked: async (_args, ctx) => {
						const { person } = personOf(ctx);
						return before === undefined ? [] : (await ctx.get(before.Before, {})).of({ thing, person }, ctx);
					},
					forget: async ({ id }, ctx) => {
						const { person } = personOf(ctx);
						if (before !== undefined) await (await ctx.get(before.Before, {})).forget({ thing, person, id }, ctx);
						suggestions.drop({ thing, person });
						return null;
					},
					ask: async ({ session, at, passage, text, requestId, offered = [] }, ctx) => {
						const principal = personOf(ctx);
						const pointed = await on(ctx, (records, call) => pointedAt(records, call, app, at));
						const said = askText(app, kind, thing, pointed, passage, text);
						if (said.length > SAID_MAX)
							throw invalid("args", `wizards: the selection is too long (${said.length})`);
						const access = await ctx.get(SessionAccess, { session, callerKey: callerKey(principal) });
						const lost = new AbortController();
						const watching = new AbortController();
						try {
							if (!sends(await until(access.answer, (now) => now !== undefined, ctx)))
								throw mayNotSend(messages);
							// Send withdrawn while the session's worker starts stops the prompt.
							const stop = () => {
								if (!watching.signal.aborted) lost.abort();
							};
							void until(access.answer, (now) => !sends(now), withAbortSignal(watching.signal, ctx)).then(
								stop,
								stop,
							);
							const data: AskData = {
								app: app.name,
								text,
								...(passage === undefined ? {} : { passage }),
								at: pointed.map(({ entity, id, title, label, value }) => ({ entity, id, title, label, value })),
							};
							await runtime.value.host.root(
								async (root) =>
									(await root.get(SessionControl, { session })).send(
										{
											text: said,
											author: { kind: "person", person: principal.person, name: principal.name },
											entry: { kind: entry.kind, data },
											requestId: `${thing}:${requestId}`,
											whenBusy: "followUp",
										},
										root,
									),
								withAbortSignal(lost.signal, ctx),
							);
							const [record] = at;
							// A whole record alone: what is said of one field or passage is no task to learn from.
							if (
								before !== undefined &&
								at.length === 1 &&
								record?.field === undefined &&
								passage === undefined &&
								app.entities[record!.entity]?.suggests !== undefined
							) {
								const asked = askedOf(requestId, new Date().toISOString(), text, offered);
								const { person } = principal;
								await (await ctx.get(before.Before, {})).add({ thing, person, asked }, ctx);
								suggestions.drop({ thing, person, ...record! });
							}
							return null;
						} catch (error) {
							if (lost.signal.aborted) throw mayNotSend(messages);
							throw error;
						} finally {
							watching.abort();
							access.release();
						}
					},
				};
			},
		});
	});
}

function personOf({ principal }: Ctx<PiRoamPrincipal>) {
	if (principal?.kind !== "person") throw forbidden("wizards: only a person asks");
	return principal;
}

const sends = (now: { readonly ticks: readonly string[] } | null | undefined) => now?.ticks.includes("send") === true;

const mayNotSend = (messages: AppMessages) =>
	forbidden("wizards: you may not write in this chat", { message: messages.message("mayNotSend") });

type Pointed = AskData["at"][number] & { readonly field?: string; readonly plain: string };

/** What was pointed at, read from the records now: the page names places, never values. */
async function pointedAt(
	records: Records,
	call: Call,
	app: App,
	at: readonly { readonly entity: string; readonly id: string; readonly field?: string | undefined }[],
): Promise<Pointed[]> {
	return Promise.all(
		at.map(async ({ entity, id, field }) => {
			const page = await records.record(call, entity, id);
			const of = app.entities[entity];
			if (page === null || of === undefined) throw invalid("args", `wizards: there is no ${entity} ${id} any more`);
			const title = String(page.row[of.title] ?? "");
			const known = field === undefined ? undefined : of.fields[field];
			if (field === undefined || known === undefined || known.hidden)
				return { entity, id, title, label: say(of.label, "en"), value: title, plain: JSON.stringify(page.row) };
			const value = shownValue(field, known, page.row, "de");
			return {
				entity,
				id,
				title,
				field,
				label: say(known.label, "en"),
				value,
				plain: JSON.stringify(page.row[field] ?? null),
			};
		}),
	);
}

/** What the agent reads: what the person pointed at, by the ids its tools take, then their words. */
function askText(
	app: App,
	kind: AppKind,
	thing: string,
	pointed: readonly Pointed[],
	passage: string | undefined,
	text: string,
): string {
	const lines = pointed.map(
		({ entity, id, title, field, plain }) =>
			`<${field === undefined ? "record" : "field"} entity="${escaped(entity)}" id="${escaped(id)}" title="${escaped(title)}"` +
			`${field === undefined ? "" : ` field="${escaped(field)}"`}>${escaped(plain)}</${field === undefined ? "record" : "field"}>`,
	);
	return [
		`<selected app="${escaped(app.name)}" thing="${escaped(thing)}">`,
		...lines,
		...(passage === undefined ? [] : [`<passage>${escaped(passage)}</passage>`]),
		"</selected>",
		`${agentTool(kind.name, "change")}({ thing, changes: [{ entity, id, set: { <field>: <value> } }] }) changes it. The person points at it in the app and says:`,
		text,
	].join("\n");
}

const escaped = (text: string) =>
	text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
