// Every record as a thing of its own: made, named and removed with the record, found again for what was there before,
// and shared alone.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type ThingId,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import {
	owner,
	type PagePerson,
	Place,
	person,
	TEST_PLACES,
	type TestServer,
	testServer,
	thingsStore,
} from "@earendil-works/pi-roam/v1/testing";
import type { AppKind } from "../kit/kind.ts";
import type { Wanted } from "../kit/shapes.ts";
import type { SingleKind, SingleThing } from "../kit/single.ts";
import { parts as contacts } from "../plugins/contacts/contract.ts";
import { parts as invoices } from "../plugins/invoices/contract.ts";
import { parts as knowledge } from "../plugins/knowledge/contract.ts";
import { parts as offers } from "../plugins/offers/contract.ts";
import { parts as organization } from "../plugins/organization/contract.ts";
import { parts as projects } from "../plugins/projects/contract.ts";
import { parts as tasks } from "../plugins/tasks/contract.ts";
import { installed } from "./installed.ts";

const APPS: readonly {
	readonly app: { readonly name: string };
	readonly kind: AppKind;
	readonly single: SingleKind;
	/** The app's record as `[entity, title field]`. */
	readonly of: readonly [string, string];
}[] = [
	{ ...organization, of: ["table", "title"] },
	{ ...contacts, of: ["contact", "legal_name"] },
	{ ...offers, of: ["offer", "title"] },
	{ ...invoices, of: ["invoice", "title"] },
	{ ...projects, of: ["project", "title"] },
	{ ...tasks, of: ["task", "title"] },
	{ ...knowledge, of: ["page", "title"] },
];

type In = Ctx<PiRoamPrincipal>;
const as = async <T>(t: TestServer, who: PagePerson, fn: (ctx: In) => Promise<T>): Promise<T> =>
	(await t.client(who, context)).root((ctx) => fn(ctx as In), context);
const soon = (ctx: In) => withAbortSignal(AbortSignal.timeout(20_000), ctx);

async function place(t: TestServer, name: string) {
	const boss = await owner(t, context);
	const by = { kind: "person", person: boss.person } as const;
	const store = await thingsStore(t.host, context);
	const workspace = await store.makeWorkspace({ kind: Place.name, workspace: store.pi, name, input: {}, by }, context);
	const add = (kind: AppKind) => store.make({ kind: kind.name, workspace, name: "App", input: {}, by }, context);
	return { boss, store, workspace, add };
}

/** The names of the things of `kind` in a place once there are `count`, by thing. */
const listed = async (ctx: In, workspace: WorkspaceId, kind: SingleKind, is: (names: readonly string[]) => boolean) => {
	const { list } = await ctx.get(ThingsList, { workspace, kind: kind.name, from: "here" });
	const { rows } = await until(list, ({ rows }) => is(rows.map(({ name }) => name).sort()), soon(ctx));
	return new Map(rows.map(({ thing, name }) => [name, thing as SingleThing]));
};
const change = async (ctx: In, kind: AppKind, at: { workspace: WorkspaceId; thing: ThingId }, changes: Wanted[]) =>
	(await (await ctx.get(kind.contract, at)).change!({ changes }, ctx)).ids;

describe("a record as a thing", () => {
	for (const {
		app: { name },
		kind,
		single,
		of: [entity, title],
	} of APPS)
		it(`${name}: is made, named and removed with the record, and keeps its id over a restart`, async () => {
			let t = await testServer({ plugins: [installed(name), TEST_PLACES] }, context);
			try {
				const { boss, workspace, add } = await place(t, "Here");
				const thing = await add(kind);
				const first = await as(t, boss, async (ctx) => {
					const ids = await change(ctx, kind, { workspace, thing }, [
						{ entity, set: { [title]: "Eins" } },
						{ entity, set: { [title]: "Zwei" } },
					]);
					const made = await listed(ctx, workspace, single, (names) => names.join() === "Eins,Zwei");
					const held = await ctx.get(single.contract, { workspace, thing: made.get("Eins")! });
					assert.equal((await held.record!({}, ctx))?.row.id, ids[0]);
					const app = await ctx.get(kind.contract, { workspace, thing });
					assert.equal(await app.single!({ id: ids[0]! }, ctx), made.get("Eins"));

					await held.change!({ set: { [title]: "Drei" }, was: { [title]: "Eins" } }, ctx);
					await change(ctx, kind, { workspace, thing }, [{ entity, id: ids[1]!, remove: true }]);
					const after = await listed(ctx, workspace, single, (names) => names.join() === "Drei");
					assert.equal(after.get("Drei"), made.get("Eins"));
					return after.get("Drei")!;
				});
				// A record's title is its thing's name: one given in Pi alone goes again.
				await as(t, boss, async (ctx) => {
					const here = await ctx.get(Workspace, { workspace });
					await until(here.state, () => here.renameThing !== undefined, soon(ctx));
					await here.renameThing!({ thing: first, name: "Vier" }, ctx);
					await listed(ctx, workspace, single, (names) => names.join() === "Vier");
				});
				t = await t.restart(context);
				await as(t, boss, async (ctx) => {
					const now = await listed(ctx, workspace, single, (names) => names.join() === "Drei");
					assert.equal(now.get("Drei"), first);
				});
				await (await thingsStore(t.host, context)).remove({ workspace, thing }, context);
				await as(t, boss, (ctx) => listed(ctx, workspace, single, (names) => names.length === 0));
			} finally {
				await t.close(context);
			}
		});

	it("is shared alone: the other records and the app stay closed", async () => {
		const t = await testServer({ plugins: [installed("offers"), TEST_PLACES] }, context);
		try {
			const { kind, single } = offers;
			const { boss, workspace, add } = await place(t, "Here");
			const thing = await add(kind);
			const guest = await person(t, { name: "Gast" }, context);
			const [mine, other] = await as(t, boss, async (ctx) => {
				await change(ctx, kind, { workspace, thing }, [
					{ entity: "offer", set: { title: "Für dich", recipient_name: "Eva" } },
					{ entity: "offer", set: { title: "Geheim" } },
				]);
				const made = await listed(ctx, workspace, single, (names) => names.length === 2);
				const here = await ctx.get(Workspace, { workspace });
				await until(here.state, () => here.setRole !== undefined, soon(ctx));
				const party = { kind: "person", person: guest.person } as const;
				await here.setRole!({ party, role: "viewer", thing: made.get("Für dich")! } as never, ctx);
				return [made.get("Für dich")!, made.get("Geheim")!];
			});
			await as(t, guest, async (ctx) => {
				const held = await ctx.get(single.contract, { workspace, thing: mine });
				assert.equal((await held.record!({}, ctx))?.row.recipient_name, "Eva");
				assert.match((await held.drawn!({}, ctx))!.html, /Eva/);
				assert.equal(held.change, undefined);
			});
			const closed = { code: "forbidden" };
			await assert.rejects(
				as(t, guest, (ctx) => ctx.get(single.contract, { workspace, thing: other })),
				closed,
			);
			await assert.rejects(
				as(t, guest, (ctx) => ctx.get(kind.contract, { workspace, thing })),
				closed,
			);
			// Nor what is called what.
			await assert.rejects(
				as(t, guest, (ctx) => ctx.get(ThingsList, { workspace, kind: single.name, from: "here" })),
				closed,
			);
		} finally {
			await t.close(context);
		}
	});

	it("comes back after it was deleted, as long as the record is there", async () => {
		const t = await testServer({ plugins: [installed("tasks"), TEST_PLACES] }, context);
		try {
			const { kind, single } = tasks;
			const { boss, store, workspace, add } = await place(t, "Here");
			const thing = await add(kind);
			await as(t, boss, async (ctx) => {
				await change(ctx, kind, { workspace, thing }, [{ entity: "task", set: { title: "Anrufen" } }]);
				const made = (await listed(ctx, workspace, single, (names) => names.length === 1)).get("Anrufen")!;
				await store.remove({ workspace, thing: made }, context);
				await listed(ctx, workspace, single, (names) => names.length === 0);
				await change(ctx, kind, { workspace, thing }, [{ entity: "task", set: { title: "Schreiben" } }]);
				const again = await listed(ctx, workspace, single, (names) => names.length === 2);
				assert.equal(again.get("Anrufen"), made);
			});
		} finally {
			await t.close(context);
		}
	});

	it("is there for 2,000 contacts a moment after they were imported", async () => {
		const t = await testServer({ plugins: [installed("contacts"), TEST_PLACES] }, context);
		try {
			const { kind, single } = contacts;
			const { boss, workspace, add } = await place(t, "Here");
			const thing = await add(kind);
			await as(t, boss, async (ctx) => {
				const from = performance.now();
				for (let at = 0; at < 2_000; at += 200)
					await change(
						ctx,
						kind,
						{ workspace, thing },
						Array.from({ length: 200 }, (_, nr) => ({
							entity: "contact",
							set: { legal_name: `Firma ${at + nr}` },
						})),
					);
				const written = performance.now();
				await listed(ctx, workspace, single, (names) => names.length === 2_000);
				console.log(
					`written ${Math.round(written - from)} ms, things ${Math.round(performance.now() - written)} ms`,
				);
			});
		} finally {
			await t.close(context);
		}
	});
});
