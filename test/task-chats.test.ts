// A task an agent has follows its chat: it works, waits for a person, and works again; closed it stays closed.

import assert from "node:assert/strict";
import { it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	sessionOf,
	ThingsList,
	until,
	type WorkspaceId,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids as faux,
	owner,
	person,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	testServer,
	thingsStore,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import type { PlainRow } from "../kit/define.ts";
import { stateFrom } from "../logic/tasks.ts";
import { OrganizationPlace } from "../plugins/setup/contract.ts";
import { parts } from "../plugins/tasks/contract.ts";
import { installed } from "./installed.ts";

it("says what a chat means for its task", () => {
	const chat = (run: "idle" | "busy" | "failed" | "stopped", answered = true) => ({ run, answered });
	assert.equal(stateFrom("in_progress", chat("idle", false)), "in_progress");
	assert.equal(stateFrom("in_progress", chat("idle")), "request");
	assert.equal(stateFrom("in_progress", chat("failed", false)), "request");
	assert.equal(stateFrom("request", chat("busy")), "in_progress");
	assert.equal(stateFrom("in_progress", undefined), "request");
	for (const closed of ["todo", "done", "cancelled"] as const) assert.equal(stateFrom(closed, chat("busy")), closed);
});

it("a task an agent has follows its chat", async () => {
	const t = await testServer({ plugins: [installed(), TEST_MODEL_PROVIDER] }, context);
	try {
		const anna = await owner(t, context);
		const by = { kind: "person", person: anna.person } as const;
		const store = await thingsStore(t.host, context);
		const office = await store.makeWorkspace(
			{ kind: OrganizationPlace.name, workspace: store.pi, name: "engrd", input: {}, by },
			context,
		);
		const provider = await testModelProvider(t, { workspace: store.pi, by: anna, script: ["Which one?"] }, context);
		const model = { provider, model: faux.model("faux-1"), thinking: "off" } as const;
		const chat = await t.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const input = { workspace: office, name: "Chat", input: { model }, by };
			return (await makeWorkspace(things, SessionWorkspace, input, ctx)).workspace;
		}, context);
		await (await t.client(anna, context)).root(async (ctx: Ctx<PiRoamPrincipal>) => {
			const { list } = await ctx.get(ThingsList, { workspace: office, kind: parts.kind.name, from: "" });
			const { rows } = await until(list, ({ rows }) => rows.length > 0, within("the tasks", ctx));
			const app = await ctx.get(parts.kind.contract, { workspace: office, thing: rows[0]!.thing });
			await until(app.revision!, () => app.change !== undefined, within("the right to write", ctx));
			const set = (id: string, set: PlainRow | Record<string, string>) =>
				app.change!({ changes: [{ entity: "task", id, set }] }, ctx);
			const {
				ids: [id],
			} = await app.change!({ changes: [{ entity: "task", set: { title: "Book a room" } }] }, ctx);
			const reaches = async (state: string) => {
				for (const end = Date.now() + 20_000; ; ) {
					const now = app.revision!.value;
					const { status } = (await app.record!({ entity: "task", id: id! }, ctx))!.row;
					if (status === state) return;
					assert.ok(Date.now() < end, `${status}, not ${state}`);
					const soon = withAbortSignal(AbortSignal.timeout(1_000), ctx);
					await until(app.revision!, (one) => one !== now, soon).catch(() => {});
				}
			};
			const ask = (requestId: string) =>
				app.ask!(
					{ session: sessionOf(chat), at: [{ entity: "task", id: id! }], text: "Do this task", requestId },
					ctx,
				);

			await set(id!, { assignee_kind: "agent", chat, status: "in_progress" });
			await ask("one");
			await reaches("request");
			await set(id!, { status: "done" });
			await ask("two");
			await new Promise((done) => setTimeout(done, 1_500));
			await reaches("done");
			// A person takes it over: it has no chat any more.
			await set(id!, { assignee_kind: "none", status: "todo" });
			assert.equal((await app.record!({ entity: "task", id: id! }, ctx))!.row.chat, null);
		}, context);
	} finally {
		await t.close(context);
	}
});

it("goes from person to agent, to another agent, and back", async () => {
	const t = await testServer({ plugins: [installed(), TEST_MODEL_PROVIDER] }, context);
	try {
		const anna = await owner(t, context);
		const by = { kind: "person", person: anna.person } as const;
		const store = await thingsStore(t.host, context);
		const office = await store.makeWorkspace(
			{ kind: OrganizationPlace.name, workspace: store.pi, name: "engrd", input: {}, by },
			context,
		);
		const lena = await person(t, { name: "Lena", in: [office], role: "editor" }, context);
		const made = (name: string) =>
			store.makeWorkspace({ kind: SessionWorkspace.name, workspace: office, name, input: {}, by }, context);
		const [first, second] = [await made("First"), await made("Second")];
		const thing = await (await t.client(anna, context)).root(async (ctx: Ctx<PiRoamPrincipal>) => {
			const { list } = await ctx.get(ThingsList, { workspace: office, kind: parts.kind.name, from: "" });
			return (await until(list, ({ rows }) => rows.length > 0, within("the tasks", ctx))).rows[0]!.thing;
		}, context);

		type Tasks = Awaited<ReturnType<typeof held>>;
		const held = (ctx: Ctx<PiRoamPrincipal>, workspace: WorkspaceId) =>
			ctx.get(parts.kind.contract, { workspace, thing: thing as never });
		type Doing = <T>(fn: (tasks: Tasks, ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => Promise<T>;
		const asPerson =
			(who: typeof anna): Doing =>
			async (fn) =>
				(await t.client(who, context)).root(
					async (ctx) => fn(await held(ctx as Ctx<PiRoamPrincipal>, office), ctx as Ctx<PiRoamPrincipal>),
					context,
				);
		const asAgent =
			(chat: WorkspaceId): Doing =>
			(fn) =>
				t.host.root(
					async (ctx) => fn(await held(ctx as Ctx<PiRoamPrincipal>, chat), ctx as Ctx<PiRoamPrincipal>),
					context,
					{ principal: { kind: "worker", session: sessionOf(chat) } },
				);
		const set = (doing: Doing, id: string, set: Record<string, string | null>) =>
			doing((tasks, ctx) => tasks.change!({ changes: [{ entity: "task", id, set }] }, ctx));
		const take = (doing: Doing, id: string) => doing((tasks, ctx) => tasks.act!({ action: "take", id }, ctx));
		const says = (doing: Doing, task_id: string, content: string) =>
			doing((tasks, ctx) => tasks.change!({ changes: [{ entity: "comment", set: { task_id, content } }] }, ctx));
		const now = async (id: string) => {
			const { row } = (await asPerson(anna)((tasks, ctx) => tasks.record!({ entity: "task", id }, ctx)))!;
			return [row.assignee_kind, row.assignee_id, row.chat, row.status];
		};

		const {
			ids: [id],
		} = await asPerson(anna)((tasks, ctx) =>
			tasks.change!({ changes: [{ entity: "task", set: { title: "Book a room" } }] }, ctx),
		);
		assert.deepEqual(await now(id!), ["none", null, null, "todo"]);
		// A person has it, and another one.
		await take(asPerson(anna), id!);
		assert.deepEqual(await now(id!), ["person", anna.person, null, "in_progress"]);
		await set(asPerson(anna), id!, { assignee_id: lena.person });
		assert.deepEqual(await now(id!), ["person", lena.person, null, "in_progress"]);
		// An agent takes it on, and another agent from that one.
		await take(asAgent(first), id!);
		assert.deepEqual(await now(id!), ["agent", null, first, "in_progress"]);
		await says(asAgent(first), id!, "Room 2 is free, not booked yet.");
		await set(asAgent(first), id!, { chat: null, status: "todo" });
		assert.deepEqual(await now(id!), ["agent", null, null, "todo"], "for an agent, none has begun");
		await take(asAgent(second), id!);
		assert.deepEqual(await now(id!), ["agent", null, second, "in_progress"]);
		// The agent gives it to a person: planned again, and what its chat does then changes nothing.
		await says(asAgent(second), id!, "Lena has the key.");
		await set(asAgent(second), id!, { assignee_kind: "person", assignee_id: lena.person });
		assert.deepEqual(await now(id!), ["person", lena.person, null, "todo"]);
		await take(asPerson(lena), id!);
		await set(asPerson(lena), id!, { status: "done" });
		await assert.rejects(take(asAgent(first), id!), /is closed/);
		const page = (await asPerson(anna)((tasks, ctx) => tasks.record!({ entity: "task", id: id! }, ctx)))!;
		assert.equal(page.row.status, "done");
		assert.deepEqual(
			page.children.find(({ entity }) => entity.endsWith("comment"))!.rows.map(({ content }) => content),
			["Room 2 is free, not booked yet.", "Lena has the key."],
		);
		// Everybody who had it is in its history.
		assert.deepEqual(new Set(page.history.map(({ who }) => who)), new Set([anna.name, "Lena", "Agent"]));
	} finally {
		await t.close(context);
	}
});
