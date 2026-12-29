// What a theme sets for the apps: with its values they are in its colors, without them in their own.

import assert from "node:assert/strict";
import { after, it } from "node:test";
import { DESKTOP } from "@earendil-works/pi-roam/v1/testing";
import { openWorld, type World } from "./world.ts";

let world: World | undefined;
after(() => world?.close());

it("takes the page, the cards, the accent and the size from a theme", async () => {
	world = await openWorld(DESKTOP);
	const { page } = world;
	const js = <T>(code: string) => page.browser.evaluate<T>(code);
	await page.open(world.path("offers"));
	for (const end = Date.now() + 20_000; !(await js(`document.querySelector(".wizards-app") !== null`)); )
		if (Date.now() > end) throw new Error("never: the app");
	const values = `(() => {
		const app = document.querySelector(".wizards-app");
		const own = getComputedStyle(app);
		return {
			page: own.backgroundColor,
			around: getComputedStyle(document.querySelector("main main")).backgroundColor,
			card: own.getPropertyValue("--card"),
			accent: own.getPropertyValue("--raw-primary"),
			rem: own.getPropertyValue("--wizards-rem"),
		};
	})()`;
	const plain = await js<Record<string, string>>(values);
	assert.equal(plain.page, plain.around);
	assert.equal(plain.accent, "#e0531b");
	await js(`(() => {
		const root = document.documentElement.style;
		root.setProperty("--wizards-page", "rgb(1, 2, 3)");
		root.setProperty("--wizards-card", "#040506");
		root.setProperty("--wizards-accent", "#070809");
		const sheet = new CSSStyleSheet();
		sheet.replaceSync("html[data-size] .wizards-ui { --wizards-rem: 20px; }");
		document.adoptedStyleSheets.push(sheet);
		document.documentElement.dataset.size = "";
	})()`);
	assert.deepEqual(await js(values), {
		page: "rgb(1, 2, 3)",
		around: "rgb(1, 2, 3)",
		card: "#040506",
		accent: "#070809",
		rem: "20px",
	});
});
