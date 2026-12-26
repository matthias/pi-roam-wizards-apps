// Somebody let in on one project of an organization gets that project and nothing else, not by asking an agent either.

import assert from "node:assert/strict";
import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type KindName,
	type PiRoamPrincipal,
	sessionOf,
	ThingsList,
	until,
	Workspace,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { owner, Place, person, TEST_PLACES, testServer, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { parts as projects } from "../plugins/projects/contract.ts";
import { parts as tasks } from "../plugins/tasks/contract.ts";
import { installed } from "./installed.ts";

type In = Ctx<PiRoamPrincipal>;
const soon = (ctx: In) => withAbortSignal(AbortSignal.timeout(20_000), ctx);

it("a guest of one project reaches no other records", async () => {
	const t = await testServer({ plugins: [installed(), TEST_PLACES] }, context);
	try {
		const boss = await owner(t, context);
		const guest = await person(t, { name: "Kundin" }, context);
		const by = { kind: "person", person: boss.person } as const;
		const store = await thingsStore(t.host, context);
		const org = await store.makeWorkspace(
			{ kind: Place.name, workspace: store.pi, name: "Org", input: {}, by },
			context,
		);
		const make = (kind: KindName) => store.make({ kind, workspace: org, name: kind, input: {}, by }, context);
		const apps = [
			{ parts: projects, thing: await make(projects.kind.name), entity: "project" },
			{ parts: tasks, thing: await make(tasks.kind.name), entity: "task" },
		] as const;
		const mate = await person(t, { name: "Lena", in: [org], role: "viewer" }, context);
		const root = async <T>(who: typeof boss, fn: (ctx: In) => Promise<T>) =>
			(await t.client(who, context)).root((ctx) => fn(ctx as In), context);
		const input = { folder: realpathSync(mkdtempSync(`${tmpdir()}/project-`)) };
		const site = await store.makeWorkspace(
			{ kind: Project.name, workspace: org, name: "Website", input, by },
			context,
		);
		const chat = await store.makeWorkspace(
			{ kind: SessionWorkspace.name, workspace: site, name: "Chat", input: {}, by },
			context,
		);
		await root(boss, async (ctx) => {
			for (const { parts, thing, entity } of apps) {
				const held = await ctx.get(parts.kind.contract, { workspace: org, thing });
				await held.change!({ changes: [{ entity, set: { title: "Somebody else's" } }] }, ctx);
			}
			const { list } = await ctx.get(ThingsList, { workspace: site, kind: projects.single.name, from: "here" });
			await until(list, ({ rows }) => rows.length === 1, soon(ctx));
			const held = await ctx.get(projects.kind.contract, { workspace: org, thing: apps[0].thing });
			await held.change!({ changes: [{ entity: "note", set: { project_id: site, title: "Internal" } }] }, ctx);
		});
		const agent = <T>(fn: (ctx: In) => Promise<T>) =>
			t.host.root((ctx) => fn(ctx as In), context, { principal: { kind: "worker", session: sessionOf(chat) } });

		const through = async (ctx: In, workspace: typeof site, { parts, thing, entity }: (typeof apps)[number]) =>
			(await (await ctx.get(parts.kind.contract, { workspace, thing })).find!({ entity }, ctx)).rows.length;
		const write = async (ctx: In, workspace: typeof site, { parts, thing, entity }: (typeof apps)[number]) =>
			(await ctx.get(parts.kind.contract, { workspace, thing })).change!(
				{ changes: [{ entity, set: { title: "New" } }] },
				ctx,
			);
		const letIn = () =>
			root(boss, async (ctx) => {
				const project = await ctx.get(Workspace, { workspace: site });
				await until(project.state, () => project.setRole !== undefined, soon(ctx));
				await project.setRole!({ party: { kind: "person", person: guest.person }, role: "editor" }, ctx);
				await project.setRole!({ party: { kind: "person", person: mate.person }, role: "editor" }, ctx);
			});
		// Among the organization's own people the agents of a project's chat use the apps.
		for (const app of apps) await agent(async (ctx) => assert.ok((await through(ctx, chat, app)) > 0));
		await letIn();
		for (const app of apps) {
			await root(guest, async (ctx) => {
				await assert.rejects(through(ctx, site, app), /a place you are not in/);
				await assert.rejects(write(ctx, site, app), /a place you are not in/);
			});
			// Who only reads in the organization writes no more through a project.
			await root(mate, async (ctx) => {
				assert.ok((await through(ctx, site, app)) > 0);
				await assert.rejects(write(ctx, site, app), /a place you are not in/);
			});
			// The guest is in the chat too, and could ask its agents.
			await agent(async (ctx) => {
				await assert.rejects(through(ctx, chat, app), /somebody in this chat/);
				await assert.rejects(write(ctx, chat, app), /somebody in this chat/);
			});
		}
		// The guest gets the project itself.
		await root(guest, async (ctx) => {
			const { list } = await ctx.get(ThingsList, { workspace: site, kind: projects.single.name, from: "here" });
			const { rows } = await until(list, ({ rows }) => rows.length === 1, soon(ctx));
			const one = await ctx.get(projects.single.contract, { workspace: site, thing: rows[0]!.thing as never });
			const page = await one.record!({}, ctx);
			assert.equal(page?.row.title, "Website");
			// Its notes are the team's own.
			assert.equal(
				page?.children.some(({ entity }) => entity.includes("note")),
				false,
			);
		});
		// In a private chat the agents work on, with the people of the organization only.
		await store.setPrivate({ workspace: chat, private: true }, context);
		for (const app of apps)
			await agent(async (ctx) => {
				assert.ok((await through(ctx, chat, app)) > 0);
				await write(ctx, chat, app);
			});
	} finally {
		await t.close(context);
	}
});
