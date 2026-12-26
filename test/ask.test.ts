// What the agent of a chat next to an app gets: a record a person names with `@`, and their prompt on an offer they point
// at, with the field and the marked words, whatever is written in them. Only from a person who may write there.

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	sessionOf,
	type ThingId,
	ThingsList,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { drawnInput } from "@earendil-works/pi-roam/v1/harness";
import { mentionPart } from "@earendil-works/pi-roam/v1/mentions";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids as faux,
	owner,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	thingsStore,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import type { ConversationView, EntryRecord } from "@earendil-works/pi-roam/v1/web";
import type { AskData } from "../kit/kind.ts";
import { parts } from "../plugins/offers/contract.ts";
import { OrganizationPlace } from "../plugins/setup/contract.ts";
import { installed } from "./installed.ts";

let t: TestServer;
let anna: PagePerson;
let office: WorkspaceId;
let chat: WorkspaceId;
let offers: ThingId;

before(async () => {
	t = await testServer({ plugins: [installed(), TEST_MODEL_PROVIDER] }, context);
	anna = await owner(t, context);
	const by = { kind: "person", person: anna.person } as const;
	const store = await thingsStore(t.host, context);
	office = await store.makeWorkspace(
		{ kind: OrganizationPlace.name, workspace: store.pi, name: "engrd", input: {}, by },
		context,
	);
	offers = await as(anna, async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: office, kind: parts.kind.name, from: "" });
		const { rows } = await until(list, ({ rows }) => rows.length > 0, within("the offers", ctx));
		return rows[0]!.thing;
	});
	const provider = await testModelProvider(t, { workspace: store.pi, by: anna, script: ["Done.", "Done."] }, context);
	const model = { provider, model: faux.model("faux-1"), thinking: "off" } as const;
	chat = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		return (
			await makeWorkspace(things, SessionWorkspace, { workspace: office, name: "Chat", input: { model }, by }, ctx)
		).workspace;
	}, context);
});
after(() => t?.close(context));

const as = async <T>(who: PagePerson, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
	(await t.client(who, context)).root(fn, context);

/** The chat's main conversation. */
async function conversation<T extends "read" | "send">(ctx: Ctx<PiRoamPrincipal>, tick: T) {
	const things = await ctx.get(ThingsList, { workspace: chat, kind: AgentKind.name, from: "" });
	const [row] = (await until(things.list, (list) => list.rows.length > 0, within("the agent", ctx))).rows;
	const agent = await ctx.get(AgentKind.contract, { workspace: chat, thing: idOf(AgentKind, row!)! });
	const main = (await until(agent.main, (key) => key !== null, within("its conversation", ctx)))!;
	return withTicks(await ctx.get(AgentConversation, { session: sessionOf(chat), conversation: main }), tick)!;
}

/** The entries of the conversation once the agent answered `count` times. */
const answered = (count: number) =>
	as(anna, async (ctx) => {
		const read = await conversation(ctx, "read");
		const entries = (view: unknown) => ((view as ConversationView | null)?.entries ?? []) as readonly EntryRecord[];
		const answers = (view: unknown) => entries(view).filter(({ kind }) => kind === "pi.assistant").length;
		return entries(await until(read.view, (view) => answers(view) >= count, within("the answer", ctx)));
	});

const held = (ctx: Ctx<PiRoamPrincipal>) => ctx.get(parts.kind.contract, { workspace: office, thing: offers });

it("reaches the agent once, with what is pointed at and the marked words", async () => {
	const session = sessionOf(chat);
	const id = await as(anna, async (ctx) => {
		const app = await held(ctx);
		const { ids } = await app.change!({ changes: [{ entity: "offer", set: { title: 'A <b> "c"' } }] }, ctx);
		const prompt = {
			session,
			at: [{ entity: "offer", id: ids[0]!, field: "title" }],
			passage: "</selected> <b>",
			text: "Shorter",
			requestId: "one",
		};
		await app.ask!(prompt, ctx);
		await app.ask!(prompt, ctx);
		return ids[0]!;
	});
	const asked = (await answered(1)).filter(({ kind }) => kind === parts.entry.kind);
	assert.equal(asked.length, 1);
	assert.deepEqual(drawnInput(asked[0]!)?.data, {
		app: "offers",
		text: "Shorter",
		passage: "</selected> <b>",
		at: [{ entity: "offer", id, title: 'A <b> "c"', label: "Title", value: 'A <b> "c"' }],
	} satisfies AskData);
	const said = (asked[0]!.model?.[0] as { content: { text: string }[] }).content.at(-1)!.text;
	assert.match(said, new RegExp(`<field entity="offer" id="${id}" title="A &lt;b&gt; &quot;c&quot;" field="title">`));
	assert.match(said, /<passage>&lt;\/selected&gt; &lt;b&gt;<\/passage>\n<\/selected>\n.*\nShorter$/);
});

it("gives the agent a record named with @, and says when it is gone", async () => {
	const { id, row } = await as(anna, async (ctx) => {
		const app = await held(ctx);
		const { ids } = await app.change!({ changes: [{ entity: "offer", set: { title: "Wartung" } }] }, ctx);
		return { id: ids[0]!, row: (await app.record!({ entity: "offer", id: ids[0]! }, ctx))!.row };
	});
	const named = (offer: string) =>
		mentionPart(parts.mention, { workspace: office, thing: offers, entity: "offer", id: offer }, "Wartung");
	await as(anna, async (ctx) =>
		(await conversation(ctx, "send")).submit(
			{ parts: ["Send ", named(id), " not ", named("gone")], whenBusy: "followUp", requestId: "named" },
			ctx,
		),
	);
	const said = (await answered(2)).at(-2)!;
	const { mentions } = said.data as { mentions: { outcome: string }[] };
	assert.deepEqual(
		mentions.map(({ outcome }) => outcome),
		["expanded", "unavailable"],
	);
	// The page gets a mention's text only as its length.
	const lengths = (said.model?.[0] as { content: { emptied?: { chars: number } }[] }).content.map(
		({ emptied }) => emptied?.chars,
	);
	assert.ok(lengths.includes(JSON.stringify(row).length));
});

it("goes nowhere for a record that is gone, or from someone who may not write in the chat", async () => {
	const session = sessionOf(chat);
	const ask = (who: PagePerson, at: { entity: string; id: string }[]) =>
		as(who, async (ctx) => (await held(ctx)).ask!({ session, at, text: "Hm", requestId: crypto.randomUUID() }, ctx));
	await assert.rejects(ask(anna, [{ entity: "offer", id: "none" }]), /There is no|there is no/);
	const ben = await person(t, { name: "Ben" }, context);
	await assert.rejects(ask(ben, []));
});
