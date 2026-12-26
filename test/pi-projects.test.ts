// The projects of Pi and their records: made, named and archived together, open to who is let in on the project.

import assert from "node:assert/strict";
import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { it } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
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
import type { PlainRow } from "../kit/define.ts";
import type { Wanted } from "../kit/shapes.ts";
import type { SingleThing } from "../kit/single.ts";
import { OverviewView, parts as projects } from "../plugins/projects/contract.ts";
import { installed } from "./installed.ts";

type In = Ctx<PiRoamPrincipal>;
const as = async <T>(t: TestServer, who: PagePerson, fn: (ctx: In) => Promise<T>): Promise<T> =>
	(await t.client(who, context)).root((ctx) => fn(ctx as In), context);
const soon = (ctx: In) => withAbortSignal(AbortSignal.timeout(20_000), ctx);
const folder = () => realpathSync(mkdtempSync(`${tmpdir()}/project-`));

it("a project of Pi and its record are one", async () => {
	let t = await testServer({ plugins: [installed("projects"), TEST_PLACES] }, context);
	try {
		const boss = await owner(t, context);
		const guest = await person(t, { name: "Kundin" }, context);
		const by = { kind: "person", person: boss.person } as const;
		const store = await thingsStore(t.host, context);
		const org = await store.makeWorkspace(
			{ kind: Place.name, workspace: store.pi, name: "Org", input: {}, by },
			context,
		);
		const app = await store.make(
			{ kind: projects.kind.name, workspace: org, name: "Projects", input: {}, by },
			context,
		);
		const work = async (ctx: In) => {
			const here = await ctx.get(Workspace, { workspace: org });
			await until(here.state, () => here.makeWorkspace !== undefined, soon(ctx));
			const held = await ctx.get(projects.kind.contract, { workspace: org, thing: app });
			const once = async (is: (rows: readonly PlainRow[]) => boolean): Promise<readonly PlainRow[]> => {
				for (const end = Date.now() + 20_000; ; ) {
					const now = held.revision!.value;
					const rows = (await held.find!({ entity: "project" }, ctx)).rows as PlainRow[];
					if (is(rows)) return rows;
					assert.ok(Date.now() < end, JSON.stringify(rows));
					await until(
						held.revision!,
						(one) => one !== now,
						withAbortSignal(AbortSignal.timeout(1_000), ctx),
					).catch(() => {});
				}
			};
			const make = async (name: string, more = {}) =>
				(await here.makeWorkspace!({ kind: Project.name, name, input: { folder: folder(), ...more } }, ctx))
					.workspace;
			const change = async (changes: Wanted[]) => (await held.change!({ changes }, ctx)).ids;
			return { here, held, once, make, change };
		};
		const site = await as(t, boss, async (ctx) => {
			const { here, held, once, make, change } = await work(ctx);
			const site = await make("Website");
			const [row] = await once((rows) => rows.length === 1);
			assert.partialDeepStrictEqual(row, { id: site, title: "Website", pi_place: site, archived: false });

			// Its thing lies in the project, for who is let in there.
			await change([{ entity: "project", id: site, set: { subtitle: "Relaunch" } }]);
			const { list } = await ctx.get(ThingsList, { workspace: site, kind: projects.single.name, from: "here" });
			const { rows } = await until(list, ({ rows }) => rows.length === 1, soon(ctx));
			const mine = rows[0]!.thing as SingleThing;
			const project = await ctx.get(Workspace, { workspace: site });
			await until(project.state, () => project.setRole !== undefined, soon(ctx));
			assert.deepEqual(project.info.value.opensWith, { kind: "view", view: OverviewView });
			await project.setRole!({ party: { kind: "person", person: guest.person }, role: "participant" }, ctx);
			await as(t, guest, async (g) => {
				const one = await g.get(projects.single.contract, { workspace: site, thing: mine });
				assert.equal((await one.record!({}, g))?.row.subtitle, "Relaunch");
				await assert.rejects(g.get(projects.kind.contract, { workspace: org, thing: app }));
			});

			// Its name is Pi's.
			await assert.rejects(change([{ entity: "project", id: site, set: { title: "Other" } }]), /rename it there/);
			await project.setName!({ name: "Website 2027" }, ctx);
			await once(([row]) => row?.title === "Website 2027");

			// A private one stays unknown here.
			await make("Secret", { private: true });
			const later = await make("Later");
			await once((rows) => rows.length >= 2);
			assert.deepEqual((await once(() => true)).map(({ title }) => title).sort(), ["Later", "Website 2027"]);
			await here.removeWorkspace!({ workspace: later }, ctx);
			await once((rows) => rows.some(({ id, archived }) => id === later && archived === true));
			await change([{ entity: "project", id: later, remove: true }]);

			// Archived there, archived here; and back.
			await assert.rejects(change([{ entity: "project", id: site, remove: true }]), /archive it there/);
			await here.archiveWorkspace!({ workspace: site, archived: true }, ctx);
			await once(([row]) => row?.archived === true);
			await here.archiveWorkspace!({ workspace: site, archived: false }, ctx);
			await once(([row]) => row?.archived === false);

			// One from before goes on in Pi: its id and phases stay, its notes are documents there.
			const [old] = await change([
				{ entity: "project", as: "old", set: { title: "Fest", subtitle: "Sommer" } },
				{ entity: "phase", set: { project_id: "old", title: "Planung" } },
				{ entity: "note", set: { project_id: "old", title: "Orte", content: "# Orte\n\n- Hof" } },
			]);
			const fest = await make("Fest");
			await once((rows) => rows.some(({ id }) => id === fest));
			await held.act!({ action: "join_pi_project", id: old!, input: { pi_project: fest } }, ctx);
			await once((rows) => rows.length === 2 && rows.some(({ id, pi_place }) => id === "old" && pi_place === fest));
			const documents = await ctx.get(ThingsList, { workspace: fest, kind: DocumentKind.name, from: "here" });
			const [document] = (await until(documents.list, ({ rows }) => rows.length === 1, soon(ctx))).rows;
			const text = await ctx.get(DocumentKind.contract, { workspace: fest, thing: document!.thing as never });
			assert.equal(document!.name, "Orte");
			for (let tries = 0; tries < 50 && (await text.readText!({}, ctx)).markdown === ""; tries++)
				await new Promise((done) => setTimeout(done, 100));
			assert.equal((await text.readText!({}, ctx)).markdown, "# Orte\n\n- Hof");
			return site;
		});
		t = await t.restart(context);
		await as(t, boss, async (ctx) => {
			const { once } = await work(ctx);
			await new Promise((done) => setTimeout(done, 3_000));
			const rows = await once((rows) => rows.length === 2);
			assert.deepEqual(
				rows.map(({ id, archived }) => [id, archived]).sort(),
				[
					["old", false],
					[site as WorkspaceId, false],
				].sort(),
			);
		});
	} finally {
		await t.close(context);
	}
});
