// Pi's Home leads to us: on a new Pi without a model, where Coding asks for one first, and later.

import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { DESKTOP, openPage, owner, TEST_MODEL_PROVIDER } from "@earendil-works/pi-roam/v1/testing";
import { hands, saying } from "./hands.ts";
import { installed } from "./installed.ts";

async function opens(plugins: string[], tile: string, page: string) {
	const opened = await openPage(
		{ plugins, viewport: DESKTOP, allowWarnings: "the pages' packages warn on their own", as: owner },
		context,
	);
	try {
		const { once, shows } = hands(() => opened);
		await opened.open("/");
		// Its intro stops at a key; a press while the page still comes in only hurries that,
		// and one while the tile opens starts that again.
		await once("Home", `document.querySelector("[data-home-view]") !== null`);
		await opened.browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
		await once(
			`the tile ${tile}`,
			`(() => { if (location.search.includes("wizards")) return true; const now = Date.now(); if (document.querySelector("[data-home-view]")?.inert || now - (window.pressed ?? 0) < 3000) return false; window.pressed = now; ${saying("button", tile)}?.click(); return false; })()`,
		);
		await shows(page);
	} finally {
		await opened.close(context);
	}
}

it("leads to the organization without a model", () => opens([installed()], "Organization", "Set up your organization"));
it("leads to the organization with a model", () =>
	opens([installed(), TEST_MODEL_PROVIDER], "Organization", "Set up your organization"));
it("leads to an app installed alone", () => opens([installed("contacts")], "Contacts", "Start"));

it("goes without Home where a hosted Pi leaves it out", async () => {
	const opened = await openPage(
		{
			plugins: [installed()],
			leaveOut: ["home", "onboarding"],
			viewport: DESKTOP,
			allowWarnings: "the pages' packages warn on their own",
			as: owner,
		},
		context,
	);
	try {
		await opened.open("/?app=wizards.setup.organization");
		await hands(() => opened).shows("Set up your organization");
	} finally {
		await opened.close(context);
	}
});
