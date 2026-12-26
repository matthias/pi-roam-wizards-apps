// What people go through: a plain Pi, one app from its own package, then Setup, which brings the others and makes
// the organization's place. Everything is installed from npm as published, our packages from a registry on this machine.

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	PI_WORKSPACE,
	type ThingId,
	ThingKindsView,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ControlPlugins } from "@earendil-works/pi-roam/v1/control";
import { owner, type TestServer, testServer, within } from "@earendil-works/pi-roam/v1/testing";
import { parts as contacts } from "../plugins/contacts/contract.ts";
import { parts as invoices } from "../plugins/invoices/contract.ts";
import { APPS } from "../plugins/setup/all.ts";
import { type Control, install } from "../plugins/setup/install.ts";
import { makeOrganization } from "../plugins/setup/make.ts";
import { registry } from "../scripts/registry.ts";

let served: Awaited<ReturnType<typeof registry>>;
let t: TestServer;
before(async () => {
	served = await registry();
	process.env.npm_config_registry = served.address;
	process.env.npm_config_prefer_online = "true";
	t = await testServer({ plugins: [], bases: "installed" }, context);
});
after(async () => {
	await t?.close(context);
	await served?.close();
});

const client = async () => t.client(await owner(t, context), context);

/** What Setup's page holds. */
async function control(): Promise<Control> {
	const plain = await (await client()).get(ControlPlugins, {}, context);
	const [plugins, sources] = [
		await until(plain.plugins, () => true, context),
		await until(plain.sources, () => true, context),
	];
	return { plain, data: { plugins, sources } } as unknown as Control;
}

async function add(source: string) {
	const { plain } = await control();
	const found = await plain.lookUp({ source }, context);
	assert.ok(found.kind === "ready", JSON.stringify(found));
	const answer = await plain.install({ ticket: found.ticket, turnOn: [] }, context);
	assert.ok(answer.kind === "installed" && answer.outcome.kind === "installed", JSON.stringify(answer));
	assert.equal(answer.rollout.kind, "applied", JSON.stringify(answer.rollout));
}

/** The names of the apps that run in this Pi, once there are `count`. */
const running = async (count: number) =>
	(await client()).root(async (ctx) => {
		const { kinds } = await ctx.get(ThingKindsView, {});
		type Kinds = Awaited<ReturnType<typeof until<typeof kinds.value>>>;
		const names = (there: Kinds) => APPS.filter(({ kind }) => kind.name in there).map(({ app }) => app.name);
		return names(await until(kinds, (there) => names(there).length === count, within(`${count} apps`, ctx)));
	}, context);

const make = async (workspace: WorkspaceId, kind: string, name: string) =>
	(await client()).root(async (ctx) => {
		const at = await ctx.get(Workspace, { workspace });
		return (await at.makeThing!({ kind: kind as never, name, input: {} }, ctx)).thing as ThingId;
	}, context);

const found = async (workspace: WorkspaceId, thing: ThingId) =>
	(await client()).root(async (ctx) => {
		const held = await ctx.get(contacts.kind.contract, { workspace, thing } as never);
		return (await held.find!({ entity: "contact" }, ctx)).rows.map(({ legal_name }) => legal_name);
	}, context);

/** The kinds of the things in a place, once there are `count` of ours. */
const thingsIn = async (workspace: WorkspaceId, count: number) =>
	(await client()).root(async (ctx) => {
		const kinds: string[] = [];
		for (const { kind, app } of APPS) {
			const list = await ctx.get(ThingsList, { workspace, kind: kind.name, from: "here" });
			const { rows } = await until(list.list, () => true, ctx);
			if (rows.length > 0) kinds.push(app.name);
		}
		assert.equal(kinds.length, count, kinds.join(", "));
		return kinds;
	}, context);

let pi: WorkspaceId;
let book: ThingId;
let organization: WorkspaceId;

it("installs one app alone, which works", async () => {
	assert.deepEqual(await running(0), []);
	await add("npm:@getwizards/pi-roam-contacts");
	assert.deepEqual(await running(1), ["contacts"]);
	pi = PI_WORKSPACE;
	book = await make(pi, contacts.kind.name, "Contacts");
	await (await client()).root(async (ctx) => {
		const held = await ctx.get(contacts.kind.contract, { workspace: pi, thing: book } as never);
		await held.change!({ changes: [{ entity: "contact", set: { legal_name: "Müller Möbel" } }] }, ctx);
	}, context);
	assert.deepEqual(await found(pi, book), ["Müller Möbel"]);
});

it("takes a second app beside it", async () => {
	await add("npm:@getwizards/pi-roam-tasks");
	assert.deepEqual((await running(2)).toSorted(), ["contacts", "tasks"]);
	const { data } = await control();
	const problems = data.plugins.rows.filter(({ manifest }) => manifest === null);
	assert.deepEqual(problems, []);
});

it("brings the other apps with Setup, and keeps what the first one has", async () => {
	await add("npm:@getwizards/pi-roam-wizards-apps-setup");
	await install(await control(), ["contacts", "offers", "invoices"], context);
	assert.equal((await running(APPS.length)).length, APPS.length);
	const { data } = await control();
	assert.deepEqual(
		data.sources.rows.map(({ source }) => source).filter((source) => source.includes("@getwizards/")),
		["npm:@getwizards/pi-roam-apps", "npm:@getwizards/pi-roam-wizards-apps-setup"],
	);
	assert.deepEqual(await found(pi, book), ["Müller Möbel"]);
});

it("makes an organization with the chosen apps, the first one moved in with what it has", async () => {
	organization = await (await client()).root(
		(ctx) =>
			makeOrganization(
				(workspace) => ctx.get(Workspace, { workspace }),
				{ name: "Müller", apps: ["contacts", "offers"], there: [{ app: "contacts", thing: book }] },
				ctx,
			),
		context,
	);
	assert.deepEqual(await thingsIn(organization, 2), ["contacts", "offers"]);
	assert.deepEqual(await thingsIn(pi, 0), []);
	assert.deepEqual(await found(organization, book), ["Müller Möbel"]);
});

it("goes on with the others when one is turned off, and has it again when it is on", async () => {
	const { plain } = await control();
	assert.equal((await plain.switch({ plugins: ["wizards.offers"], on: false }, context)).kind, "delivered");
	assert.ok(!(await running(APPS.length - 1)).includes("offers"));
	assert.deepEqual(await found(organization, book), ["Müller Möbel"]);
	await make(organization, invoices.kind.name, "Invoices");
	// The way Setup turns on what is there already.
	await install(await control(), ["offers"], context);
	assert.ok((await running(APPS.length)).includes("offers"));
	assert.deepEqual(await thingsIn(organization, 3), ["contacts", "offers", "invoices"]);
});
