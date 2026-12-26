// Every app's page while the app is the only one of ours on the Pi: it opens, and a first record is made by hand.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DESKTOP } from "@earendil-works/pi-roam/v1/testing";
import { hands, saying } from "./hands.ts";
import { type AppName, openWorld, type World } from "./world.ts";

/** Opens the page of `app`, alone on its Pi. */
async function alone(
	app: AppName,
	fn: (on: ReturnType<typeof hands>, world: World) => Promise<unknown>,
): Promise<void> {
	const world = await openWorld(DESKTOP, "light", "owner", app);
	try {
		await world.page.open(world.path(app));
		await fn(
			hands(() => world.page),
			world,
		);
	} finally {
		await world.close();
	}
}
const field = (name: string) => `document.querySelector('[data-field="${name}"]:is(input, textarea)')`;

describe("the page of an app alone", () => {
	it("organization: its overview, without Knowledge", () =>
		alone("organization", async ({ once, shows }) => {
			await shows("Your organization");
			await once("no card for it", `document.querySelector('[data-part="knowledge"]') === null`);
		}));

	it("contacts", () =>
		alone("contacts", async ({ shows }, world) => {
			await world.change("contacts", [{ entity: "contact", set: { legal_name: "Eva Müller" } }]);
			await shows("Eva Müller");
		}));

	it("offers: the recipient is typed in, the sender comes from the settings", () =>
		alone("offers", async ({ press, once, type, shows }, world) => {
			await world.change("offers", [{ entity: "settings", id: "only", set: { sender_name: "Ada OG" } }]);
			await press("Create", saying("button", "Create offer"));
			await press("the recipient", field("recipient_name"));
			await type("Eva Müller");
			await press("the title", 'document.querySelector("#create-offer-title")');
			await type("Neue Website");
			await press("Create it", saying("[role=dialog] button", "Create offer"));
			await once("the draft", `!document.querySelector("[role=dialog]")`);
			await shows("Eva Müller");
			await shows("Ada OG");
		}));

	it("invoices: the recipient is typed in and changed", () =>
		alone("invoices", async ({ press, once, type, shows }, world) => {
			await press("Create", 'document.querySelector("[aria-label=\\"New invoice\\"]")');
			await press("the recipient", field("recipient_name"));
			await type("Eva Müller");
			await press("Create it", saying("[role=dialog] button", "New invoice"));
			await once("the draft", `!document.querySelector("[role=dialog]")`);
			await shows("Eva Müller");
			await world.page.open(world.path("invoices"));
			await press("the menu", 'document.querySelector(".wizards-app [aria-label=More]")');
			await press("Settings", saying("[role=menuitem]", "Settings"));
			await press("the sender", field("sender_name"));
			await type("Ada OG");
			await once("kept", `${field("sender_name")}?.value === "Ada OG"`);
		}));

	it("projects", () =>
		alone("projects", async ({ press, once, type }) => {
			await press("New project", 'document.querySelector("[aria-label=\\"New project\\"]")');
			await once("the title", 'document.activeElement?.id === "title"');
			await type("Sommerfest");
			await press("Create", saying("button", "Create"));
			await once(
				"its page",
				`[...document.querySelectorAll(".wizards-band input, .wizards-band textarea")].some(({ value }) => value === "Sommerfest")`,
			);
		}));

	it("tasks", () =>
		alone("tasks", async ({ shows }, world) => {
			const [task] = await world.change("tasks", [{ entity: "task", set: { title: "Ort finden" } }]);
			assert.ok(task);
			await shows("Ort finden");
		}));

	it("time: whoever signs in is there, with their own hours", () =>
		alone("time", async ({ shows }, world) => {
			await world.change("time", [{ entity: "entry", set: { hours: 1.5, manual_task_title: "Ablage" } }]);
			await shows("Ablage");
		}));

	it("knowledge", () => alone("knowledge", ({ shows }) => shows("What should your team know?")));
});
