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
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids as faux,
	owner,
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
