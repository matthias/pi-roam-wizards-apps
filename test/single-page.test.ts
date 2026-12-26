// One record on its page: opened from the app's menu, and what a person sees who has nothing but this one.

import assert from "node:assert/strict";
import { it } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context, type ThingId, Workspace, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	DESKTOP,
	openPage,
	owner,
	Place,
	person,
	TEST_PLACES,
	targetPath,
	thingsStore,
} from "@earendil-works/pi-roam/v1/testing";
import type { SingleThing } from "../kit/single.ts";
import { parts as offers } from "../plugins/offers/contract.ts";
import { hands, saying } from "./hands.ts";
import { installed } from "./installed.ts";
import { openWorld } from "./world.ts";

it("is opened with Share in the record's menu, and leads back to the app", async () => {
	const world = await openWorld(DESKTOP, "light", "owner", "offers");
	try {
		const { once, press, shows } = hands(() => world.page);
		await world.change("offers", [{ entity: "offer", set: { title: "Neue Website", recipient_name: "Eva" } }]);
		await world.page.open(world.path("offers"));
		await press("the offer", saying("td", "Neue Website"));
		await press("the menu", "document.querySelector('.wizards-app [aria-label=More]')");
		await press("Share", saying("[role=menuitem]", "Share"));
		await once("the document", `document.querySelector("[data-paper]")?.shadowRoot?.textContent.includes("Eva")`);
		await press("the way back", saying("a", "Open in Offers"));
		await once("the app's page of it", `document.querySelector(".wizards-app") !== null`);
		await shows("Neue Website");
	} finally {
		await world.close();
	}
});

it("shows a guest the one record they have, and takes their change", async () => {
	let path = "";
	let read = async (): Promise<unknown> => undefined;
	const page = await openPage(
		{
			plugins: [installed("offers"), TEST_PLACES],
			viewport: DESKTOP,
			allowWarnings: "the pages' packages warn on their own",
			as: async (server, ctx) => {
				const boss = await owner(server, ctx);
				const by = { kind: "person", person: boss.person } as const;
				const store = await thingsStore(server.host, ctx);
				const workspace: WorkspaceId = await store.makeWorkspace(
					{ kind: Place.name, workspace: store.pi, name: "engrd", input: {}, by },
					ctx,
				);
				const app: ThingId = await store.make(
					{ kind: offers.kind.name, workspace, name: "Offers", input: {}, by },
					ctx,
				);
				const guest = await person(server, { name: "Gast" }, ctx);
				const client = await server.client(boss, ctx);
				const thing = await client.root(async (at) => {
					const held = await at.get(offers.kind.contract, { workspace, thing: app });
					const { ids } = await held.change!(
						{
							changes: [
								{ entity: "offer", set: { title: "Für dich", recipient_name: "Eva" } },
								{ entity: "offer", set: { title: "Geheim" } },
							],
						},
						at,
					);
					let one: ThingId | null = null;
					for (let nr = 0; one === null && nr < 100; nr++) {
						one = await held.single!({ id: ids[0]! }, at);
						await pause(100);
					}
					const here = await at.get(Workspace, { workspace });
					await here.setRole!(
						{ party: { kind: "person", person: guest.person }, role: "editor", thing: one! },
						at,
					);
					return one! as SingleThing;
				}, ctx);
				path = targetPath([store.pi, workspace], { kind: "thing", workspace, thing });
				read = () =>
					client.root(async (at) => {
						const held = await at.get(offers.single.contract, { workspace, thing });
						return (await held.record!({}, at))?.row.title;
					}, context);
				return guest;
			},
		},
		context,
	);
	try {
		const { js, once, press, type } = hands(() => page);
		await page.open(path);
		await once("the document", `document.querySelector("[data-paper]")?.shadowRoot?.textContent.includes("Eva")`);
		assert.equal(await js(`document.body.innerText.includes("Geheim")`), false);
		assert.equal(await js(`document.body.innerText.includes("Open in Offers")`), false);
		await press("the title", `document.querySelector('[data-wizards-record] [data-field="title"]')`);
		await type(" allein");
		await press("the document", `document.querySelector("[data-paper]")`);
		await once(
			"the change in the document",
			`document.querySelector("[data-paper]").shadowRoot.textContent.includes("allein")`,
		);
		assert.match(String(await read()), /allein/);
	} finally {
		await page.close(context);
	}
});
