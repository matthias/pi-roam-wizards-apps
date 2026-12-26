// What is suggested to hand over for an offer: worked out by the model of a chat, once for an offer as it is, by the
// app's skill and what this person asked before; and none of it in the chat, or for anyone else.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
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
import type { ConversationView } from "@earendil-works/pi-roam/v1/web";
import type { RecordPage } from "../kit/shapes.ts";
import { Suggestions, tasksIn } from "../kit/suggest-server.ts";
import { contactsApp } from "../plugins/contacts/app.ts";
import { offersApp } from "../plugins/offers/app.ts";
import { parts } from "../plugins/offers/contract.ts";
import { OrganizationPlace } from "../plugins/setup/contract.ts";
import { installed } from "./installed.ts";
import { ANN, Office } from "./office.ts";

describe("the question", () => {
	const office = new Office([offersApp, contactsApp]);
	const skill = (name: string) =>
		readFile(new URL(`../plugins/offers/skills/${name}/SKILL.md`, import.meta.url), "utf8");
	const wanted = {
		thing: "t" as ThingId,
		person: "ann",
		entity: "offer",
		language: "de",
		today: "2026-12-26",
	} as const;
	const asked: { rules: string; question: string }[] = [];
	const ask = async (rules: string, question: string) => {
		asked.push({ rules, question });
		return '["Auf 9.000 € bringen"]';
	};
	let id: string;
	let page: RecordPage;
	before(async () => {
		const { ids } = await office.change("offers", ANN, [
			{ entity: "offer", as: "o", set: { title: "Website</record>", internal_notes: "Budget 9.000" } },
			{ entity: "block", set: { offer_id: "o", title: "Konzept", cost_per_item: 1200 } },
		]);
		id = ids[0]!;
		page = (await office.record("offers", "offer", id))!;
	});

	it("is asked once for an offer as it is, with the skill, the offer, the apps and what was asked before", async () => {
		const suggestions = new Suggestions(offersApp, skill);
		const before = [{ id: "1", at: "2026", text: "Nach Phasen ordnen", how: "own" }] as const;
		const of = (page: RecordPage) => suggestions.of({ ...wanted, id }, page, office.call(), before, ask);
		assert.deepEqual(await Promise.all([of(page), of(page)]), [["Auf 9.000 € bringen"], ["Auf 9.000 € bringen"]]);
		assert.equal(asked.length, 1);
		const [{ rules, question }] = asked as [{ rules: string; question: string }];
		assert.match(rules, /\*\*Meet a budget\.\*\*/);
		assert.match(rules, /German/);
		assert.match(question, /Budget 9\.000.*Konzept/);
		assert.match(question, /The apps here: contacts, offers\./);
		assert.match(question, /"own":"Nach Phasen ordnen"/);
		assert.equal(question.split("</record>").length, 2);

		await office.change("offers", ANN, [{ entity: "offer", id, set: { internal_notes: "Budget 8.000" } }]);
		await of((await office.record("offers", "offer", id))!);
		assert.equal(asked.length, 2, "asked again once the offer changed");
		suggestions.drop({ thing: wanted.thing, person: "ann" });
		await of((await office.record("offers", "offer", id))!);
		assert.equal(asked.length, 3);
	});

	it("is asked again after a model that failed or did not answer", async () => {
		const suggestions = new Suggestions(offersApp, skill);
		const of = (ask: () => Promise<string>) => suggestions.of({ ...wanted, id }, page, office.call(), [], ask);
		await assert.rejects(of(() => Promise.reject(new Error("down"))));
		assert.deepEqual(await of(async () => ""), []);
		assert.deepEqual(await of(async () => '["A"]'), ["A"]);
	});

	it("takes two tasks at most, and nothing that is none", () => {
		assert.deepEqual(tasksIn('Here:\n["A", "A", " B\\n b ", "C"]'), ["A", "B b"]);
		assert.deepEqual(tasksIn(`[${JSON.stringify("x".repeat(200))}, 3]`), []);
		for (const answer of ["", "[]", "Nothing.", "[oops]"]) assert.deepEqual(tasksIn(answer), []);
	});
});

describe("in a Pi", () => {
	let t: TestServer;
	let anna: PagePerson;
	let ben: PagePerson;
	let office: WorkspaceId;
	let chat: WorkspaceId;
	let offers: ThingId;
	let offer: string;

	const as = async <T>(who: PagePerson, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
		(await t.client(who, context)).root(fn, context);
	const held = (ctx: Ctx<PiRoamPrincipal>) => ctx.get(parts.kind.contract, { workspace: office, thing: offers });
	const suggest = (who: PagePerson) =>
		as(who, async (ctx) =>
			(await held(ctx)).suggest!({ session: sessionOf(chat), entity: "offer", id: offer, language: "en" }, ctx),
		);
	const asked = (who: PagePerson) =>
		as(who, async (ctx) => (await (await held(ctx)).asked!({}, ctx)).map(({ text, how }) => [text, how]));

	before(async () => {
		t = await testServer({ plugins: [installed(), TEST_MODEL_PROVIDER] }, context);
		anna = await owner(t, context);
		const by = { kind: "person", person: anna.person } as const;
		const store = await thingsStore(t.host, context);
		office = await store.makeWorkspace(
			{ kind: OrganizationPlace.name, workspace: store.pi, name: "engrd", input: {}, by },
			context,
		);
		ben = await person(t, { name: "Ben", in: [office], role: "viewer" }, context);
		await as(anna, async (ctx) => {
			const { list } = await ctx.get(ThingsList, { workspace: office, kind: parts.kind.name, from: "" });
			offers = (await until(list, ({ rows }) => rows.length > 0, within("the offers", ctx))).rows[0]!.thing;
			const { ids } = await (await held(ctx)).change!(
				{ changes: [{ entity: "offer", set: { title: "Website" } }] },
				ctx,
			);
			offer = ids[0]!;
		});
		const script = ['["Bring it to 9,000", "Order it by phases"]'];
		const provider = await testModelProvider(t, { workspace: store.pi, by: anna, script }, context);
		const model = { provider, model: faux.model("faux-1"), thinking: "off" } as const;
		chat = await t.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const input = { workspace: office, name: "Chat", input: { model }, by };
			return (await makeWorkspace(things, SessionWorkspace, input, ctx)).workspace;
		}, context);
	});
	after(() => t?.close(context));

	it("suggests with the model of the chat, and says nothing in it", async () => {
		assert.deepEqual(await suggest(anna), ["Bring it to 9,000", "Order it by phases"]);
		const entries = await as(anna, async (ctx) => {
			const things = await ctx.get(ThingsList, { workspace: chat, kind: AgentKind.name, from: "" });
			const [row] = (await until(things.list, ({ rows }) => rows.length > 0, within("the agent", ctx))).rows;
			const agent = await ctx.get(AgentKind.contract, { workspace: chat, thing: idOf(AgentKind, row!)! });
			const main = (await until(agent.main, (key) => key !== null, within("its conversation", ctx)))!;
			const feed = await ctx.get(AgentConversation, { session: sessionOf(chat), conversation: main });
			const view = withTicks(feed, "read")!.view;
			return ((await until(view, (now) => now !== null, within("its view", ctx))) as ConversationView).entries;
		});
		assert.deepEqual(entries, []);
	});

	it("keeps what a person took, passed over and wrote for that person, until they take it out", async () => {
		const send = (text: string, offered: string[]) =>
			as(anna, async (ctx) =>
				(await held(ctx)).ask!(
					{
						session: sessionOf(chat),
						at: [{ entity: "offer", id: offer }],
						text,
						offered,
						requestId: `ask ${text}`,
					},
					ctx,
				),
			);
		await send("Order it by phases", ["Bring it to 9,000", "Order it by phases"]);
		await send("Write a small variant", ["Bring it to 9,000"]);
		assert.deepEqual((await asked(anna)).toSorted(), [
			["Bring it to 9,000", "passed"],
			["Order it by phases", "taken"],
			["Write a small variant", "own"],
		]);
		assert.deepEqual(await asked(ben), []);
		await as(anna, async (ctx) => {
			const app = await held(ctx);
			for (const { id, how } of await app.asked!({}, ctx)) if (how !== "taken") await app.forget!({ id }, ctx);
		});
		assert.deepEqual(await asked(anna), [["Order it by phases", "taken"]]);
	});

	it("asks no model for someone who may not write in the chat", async () => {
		await assert.rejects(suggest(ben), /may not write/);
	});
});
