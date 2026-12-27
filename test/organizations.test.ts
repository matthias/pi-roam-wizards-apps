// Several organizations in one Pi: the next one is made from the menu beside New, with apps of its own.

import assert from "node:assert/strict";
import { it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	PI_WORKSPACE,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
	DESKTOP,
	openPage,
	owner,
	type PagePerson,
	targetPath,
	thingsStore,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { APPS } from "../plugins/setup/all.ts";
import { OrganizationPlace } from "../plugins/setup/contract.ts";
import { hands } from "./hands.ts";
import { installed } from "./installed.ts";

it("makes another organization from the menu beside New", async () => {
	let boss: PagePerson | undefined;
	let pi: WorkspaceId | undefined;
	const page = await openPage(
		{
			plugins: [installed()],
			viewport: DESKTOP,
			allowWarnings: "the pages' packages warn on their own",
			as: async (server, ctx) => {
				boss = await owner(server, ctx);
				const by = { kind: "person", person: boss.person } as const;
				const store = await thingsStore(server.host, ctx);
				pi = store.pi;
				await store.makeWorkspace(
					{ kind: OrganizationPlace.name, workspace: pi, name: "Alpha", input: {}, by },
					ctx,
				);
				return boss;
			},
		},
		context,
	);
	try {
		const { press, once, type } = hands(() => page);
		await page.open(targetPath([pi!], { kind: "workspace", workspace: pi! }));
		await press(
			"the menu beside New",
			`document.querySelector('[data-coding-new] + button, [aria-label="More to make"]')`,
		);
		await press(
			"New Organization",
			`[...document.querySelectorAll("[role=menuitem]")].find((e) => /^New organization/i.test(e.textContent.trim()))`,
		);
		await once("the name's field", `document.activeElement?.matches("[role=dialog] input")`);
		await type("Beta");
		await press(
			"Make",
			`[...document.querySelectorAll("[role=dialog] button")].find((e) => e.textContent.trim() === "Make" && !e.disabled && e.getAttribute("aria-disabled") !== "true")`,
		);
		await (await page.server.client(boss!, context)).root(async (ctx) => {
			const root = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
			const { rows } = await until(root.children, ({ rows }) => rows.length === 2, within("both", ctx));
			assert.deepEqual(rows.map(({ name }) => name).sort(), ["Alpha", "Beta"]);
			const lists = await Promise.all(
				rows.map(async ({ workspace }) => {
					const things = await Promise.all(
						APPS.map(async ({ kind }) => {
							const { list } = await ctx.get(ThingsList, { workspace, kind: kind.name, from: "here" });
							return (await until(list, (now) => now.rows.length === 1, within(kind.name, ctx))).rows[0]!.thing;
						}),
					);
					return things;
				}),
			);
			assert.equal(new Set(lists.flat()).size, APPS.length * 2, "each has apps of its own");
		}, context);
	} finally {
		await page.close(context);
	}
});
