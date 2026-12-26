// A hosted Pi comes with the organization's place, made once, and the place with every app of these wizards.

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { after, before, it } from "node:test";
import { BACKGROUND_CONTEXT as context, PI_WORKSPACE, ThingsList, until, Workspace } from "@earendil-works/pi-roam/v1";
import { owner, type TestServer, testServer, thingsStore, within } from "@earendil-works/pi-roam/v1/testing";
import { parts as contacts } from "../plugins/contacts/contract.ts";
import { parts as organization } from "../plugins/organization/contract.ts";
import { parts as time } from "../plugins/time/contract.ts";
import { installed } from "./installed.ts";

const APPS = `${installed()}/plugins/setup/all.ts`;
const now = readFileSync(APPS, "utf8");

let t: TestServer;
before(async () => {
	process.env.WIZARDS_COMPANY = "Müller Möbel";
	// An installation from before the time app.
	writeFileSync(APPS, now.replace("tasks, time, knowledge,", "tasks, knowledge,"));
	// As `host/policy.json` has it.
	t = await testServer({ plugins: [`${APPS}/../../..`], leaveOut: ["home", "onboarding"] }, context);
});
after(() => t?.close(context));

/** The places in Pi, once there is one. */
const places = async () =>
	(await t.client(await owner(t, context), context)).root(async (ctx) => {
		const pi = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
		const { rows } = await until(pi.children, ({ rows }) => rows.length > 0, within("a place", ctx));
		return rows.map(({ workspace, name }) => ({ workspace, name }));
	}, context);

/** The place's things of an app, once there are `count`. */
const thingsOf = async ({ kind }: { kind: { name: string } }, count: number) => {
	const [place] = await places();
	return (await t.client(await owner(t, context), context)).root(async (ctx) => {
		const list = await ctx.get(ThingsList, { workspace: place!.workspace, kind: kind.name as never, from: "here" });
		const { rows } = await until(
			list.list,
			({ rows }) => rows.length === count,
			within(`${count} ${kind.name}`, ctx),
		);
		return rows.map(({ thing }) => ({ workspace: place!.workspace, thing }));
	}, context);
};

it("makes the organization's place at the first start, and no other at the next", async () => {
	assert.deepEqual(
		(await places()).map(({ name }) => name),
		["Müller Möbel"],
	);
	await thingsOf(organization, 1);
	await thingsOf(time, 0);
	t = await t.restart(context);
	assert.deepEqual(
		(await places()).map(({ name }) => name),
		["Müller Möbel"],
	);
});

it("gives the place an app that is new, once, and none that people took away", async () => {
	const [gone] = await thingsOf(contacts, 1);
	await (await thingsStore(t.host, context)).remove(gone!, context);
	writeFileSync(APPS, now);
	await t.apply(context);
	const [added] = await thingsOf(time, 1);
	await thingsOf(contacts, 0);
	await (await thingsStore(t.host, context)).remove(added!, context);
	t = await t.restart(context);
	await thingsOf(organization, 1);
	await new Promise((done) => setTimeout(done, 1500));
	await thingsOf(time, 0);
});
