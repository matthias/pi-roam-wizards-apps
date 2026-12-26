// Every app by itself on a fresh Pi: it installs with no other plugin of ours, keeps its records over a restart, takes a
// change back, and goes with everything in it.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	owner,
	Place,
	TEST_PLACES,
	type TestServer,
	testServer,
	thingsStore,
} from "@earendil-works/pi-roam/v1/testing";
import type { AppKind } from "../kit/kind.ts";
import type { Wanted } from "../kit/shapes.ts";
import { inPieces } from "../kit/uploads.ts";
import { parts as contacts } from "../plugins/contacts/contract.ts";
import { parts as invoices } from "../plugins/invoices/contract.ts";
import { parts as knowledge } from "../plugins/knowledge/contract.ts";
import { parts as offers } from "../plugins/offers/contract.ts";
import { parts as organization } from "../plugins/organization/contract.ts";
import { parts as projects } from "../plugins/projects/contract.ts";
import { parts as setup } from "../plugins/setup/contract.ts";
import { parts as tasks } from "../plugins/tasks/contract.ts";
import { parts as time } from "../plugins/time/contract.ts";
import { installed } from "./installed.ts";

/** A first record of each app, and the field a second change writes. */
type First = {
	readonly app: { readonly name: string };
	readonly kind: AppKind;
	readonly first: Wanted;
	readonly later: Readonly<Record<string, string>>;
};
const APPS: readonly First[] = [
	{ ...organization, first: { entity: "unit", set: { name: "h", label: "Stunden" } }, later: { label: "Std." } },
	{ ...contacts, first: { entity: "contact", set: { legal_name: "Müller" } }, later: { phone: "1" } },
	{ ...offers, first: { entity: "offer", set: { title: "Site", recipient_name: "Eva" } }, later: { title: "Shop" } },
	{ ...invoices, first: { entity: "invoice", set: { recipient_name: "Eva" } }, later: { title: "Shop" } },
	{ ...projects, first: { entity: "project", set: { title: "Site" } }, later: { subtitle: "Shop" } },
	{ ...tasks, first: { entity: "task", set: { title: "Call" } }, later: { description: "Now" } },
	{ ...time, first: { entity: "entry", set: { hours: 1, manual_task_title: "Call" } }, later: { notes: "Long" } },
	{ ...knowledge, first: { entity: "page", set: { title: "Lager" } }, later: { text: "Voll" } },
	{ ...setup, first: { entity: "source", set: { title: "Preise.pdf" } }, later: { topic: "prices" } },
];

type At = { readonly workspace: WorkspaceId; readonly thing: ThingId };
type Held = Awaited<ReturnType<typeof heldOf>>;
const heldOf = (
	kind: AppKind,
	at: At,
	ctx: Parameters<Parameters<Awaited<ReturnType<TestServer["client"]>>["root"]>[0]>[0],
) => ctx.get(kind.contract, at);

/** Runs `fn` on a thing as the Pi's owner. */
const on = async <T>(t: TestServer, kind: AppKind, at: At, fn: (held: Held, ctx: never) => Promise<T>): Promise<T> =>
	(await t.client(await owner(t, context), context)).root(
		async (ctx) => fn(await heldOf(kind, at, ctx), ctx as never),
		context,
	);

/** A fresh Pi with one app in one place. */
async function opened(kind: AppKind, name: string): Promise<{ t: TestServer; readonly at: At }> {
	const t = await testServer({ plugins: [installed(name), TEST_PLACES] }, context);
	const by = { kind: "person", person: (await owner(t, context)).person } as const;
	const store = await thingsStore(t.host, context);
	const workspace = await store.makeWorkspace(
		{ kind: Place.name, workspace: store.pi, name: "Here", input: {}, by },
		context,
	);
	return {
		t,
		at: { workspace, thing: await store.make({ kind: kind.name, workspace, name, input: {}, by }, context) },
	};
}

describe("an app alone on a fresh Pi", () => {
	for (const {
		app: { name },
		kind,
		first,
		later,
	} of APPS)
		it(name, async () => {
			let t = await testServer({ plugins: [installed(name), TEST_PLACES] }, context);
			try {
				const by = { kind: "person", person: (await owner(t, context)).person } as const;
				const store = await thingsStore(t.host, context);
				const place = (name: string) =>
					store.makeWorkspace({ kind: Place.name, workspace: store.pi, name, input: {}, by }, context);
				const make = (workspace: WorkspaceId) =>
					store.make({ kind: kind.name, workspace, name, input: {}, by }, context);
				const [here, there] = [await place("Here"), await place("There")];
				const at: At = { workspace: here, thing: await make(here) };
				const other: At = { workspace: there, thing: await make(there) };
				await assert.rejects(make(here), /here already/);

				const [id] = await on(
					t,
					kind,
					at,
					async (held, ctx) => (await held.change!({ changes: [first] }, ctx)).ids,
				);
				const { entity } = first;
				const { set } = await on(t, kind, at, (held, ctx) =>
					held.change!({ changes: [{ entity, id: id!, set: later }] }, ctx),
				);
				const { id: file } = await on(t, kind, at, (held, ctx) =>
					inPieces(Buffer.from("a"), (piece) => held.keep!({ name: "a.txt", mime: "text/plain", ...piece }, ctx)),
				);
				assert.equal(file?.length, 32);

				t = await t.restart(context);
				const read = () => on(t, kind, at, (held, ctx) => held.record!({ entity, id: id! }, ctx));
				const page = (await read())!;
				assert.partialDeepStrictEqual(page.row, { ...first.set, ...later });
				assert.deepEqual(
					page.history.map(({ changes, who }) => [changes[0]!.kind, who !== ""]),
					[
						["changed", true],
						["made", true],
					],
				);
				await on(t, kind, at, (held, ctx) => held.undo!({ set }, ctx));
				const [field] = Object.keys(later);
				assert.notEqual((await read())!.row[field!], later[field!]);

				const count = (where: At) =>
					on(t, kind, where, async (held, ctx) => (await held.find!({ entity }, ctx)).total);
				assert.deepEqual([await count(at), await count(other)], [1, 0]);

				const after = await thingsStore(t.host, context);
				await after.remove(at, context);
				const again: At = {
					workspace: here,
					thing: await after.make({ kind: kind.name, workspace: here, name, input: {}, by }, context),
				};
				assert.equal(await count(again), 0);
			} finally {
				await t.close(context);
			}
		});

	it("keeps a large file whole, and an invoice's number after a restart", async () => {
		const files = await opened(organization.kind, "organization");
		try {
			const bytes = Buffer.alloc(2_000_000, "wizards ");
			const { id: file } = await on(files.t, organization.kind, files.at, (held, ctx) =>
				inPieces(bytes, (piece) => held.keep!({ name: "plan.txt", mime: "text/plain", ...piece }, ctx)),
			);
			const [asset] = await on(files.t, organization.kind, files.at, async (held, ctx) => {
				const changes = [{ entity: "asset", set: { title: "Plan", file: file! } }];
				return (await held.change!({ changes }, ctx)).ids;
			});
			files.t = await files.t.restart(context);
			const read = await on(files.t, organization.kind, files.at, (held, ctx) =>
				held.file!({ entity: "asset", id: asset!, field: "file" }, ctx),
			);
			assert.ok(Buffer.from(read.base64, "base64").equals(bytes));
		} finally {
			await files.t.close(context);
		}

		const bills = await opened(invoices.kind, "invoices");
		try {
			const issue = (as: string) =>
				on(bills.t, invoices.kind, bills.at, async (held, ctx) => {
					const own = { sender_name: "Ada OG", sender_address: "Wien" };
					await held.change!({ changes: [{ entity: "settings", id: "only", set: own }] }, ctx);
					const { ids } = await held.change!(
						{
							changes: [
								{
									entity: "invoice",
									as,
									set: { recipient_name: "Eva", recipient_city: "Graz", service_period: "Dezember" },
								},
								{ entity: "block", set: { invoice_id: as, title: "Site", cost_per_item: 100 } },
							],
						},
						ctx,
					);
					await held.act!({ action: "issue", id: ids[0]! }, ctx);
					return String((await held.record!({ entity: "invoice", id: ids[0]! }, ctx))!.row.number);
				});
			const one = await issue("one");
			bills.t = await bills.t.restart(context);
			const two = await issue("two");
			assert.equal(Number(two.split("-").at(-1)), Number(one.split("-").at(-1)) + 1);
		} finally {
			await bills.t.close(context);
		}
	});
});
