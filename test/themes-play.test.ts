// The play mode: "pi" starts it and Escape ends it, and the page below never notices.

import assert from "node:assert/strict";
import { after, it } from "node:test";
import { DESKTOP } from "@earendil-works/pi-roam/v1/testing";
import { openWorld, type World } from "./world.ts";

let world: World | undefined;
after(() => world?.close());

const LAYER = `document.querySelector("[data-wizards-play]")`;
const FIELD = `document.querySelector(".wizards-app input")`;
const LEFT = "[document.adoptedStyleSheets.length, document.body.children.length, CSS.highlights.size].join()";

it("starts with pi, leaves the page alone, and is gone after Escape", async () => {
	world = await openWorld(DESKTOP);
	const { browser } = world.page;
	const js = <T>(code: string) => browser.evaluate<T>(code);
	const rest = (time: number) => new Promise((done) => setTimeout(done, time));
	const once = async (what: string, code: string) => {
		for (const end = Date.now() + 20_000; !(await js(code)); await rest(50))
			if (Date.now() > end) throw new Error(`never: ${what}`);
	};
	const key = async (name: string, modifiers = 0) => {
		const text = name.length === 1 ? { text: name } : {};
		await browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: name, modifiers, ...text });
		await browser.call("Input.dispatchKeyEvent", { type: "keyUp", key: name, modifiers });
	};
	const isOn = () => js<boolean>(`${LAYER} !== null`);
	const word = async () => {
		await key("p");
		await key("i");
	};
	const start = async () => {
		await js("document.activeElement.blur()");
		await word();
		await once("the play mode", `${LAYER} !== null`);
	};
	const ended = (what: string) => once(what, `${LAYER} === null`);

	await world.page.open(world.path("offers"));
	await once("the app", `${FIELD} !== null && document.querySelector("aside[data-coding-sidebar]") !== null`);
	await start();
	await key("Escape");
	await ended("the end");

	await js(`${FIELD}.focus()`);
	await word();
	await rest(200);
	assert.equal(await isOn(), false, "not from a text field");
	assert.equal(await js(`${FIELD}.value`), "pi");
	await js("document.activeElement.blur()");
	await key("p");
	await rest(500);
	await key("i");
	await key("p", 1);
	await key("i", 1);
	await rest(200);
	assert.equal(await isOn(), false, "too slow, or with Alt");

	const before = await js<string>(LEFT);
	await start();
	assert.equal(await js(`getComputedStyle(${LAYER}).pointerEvents`), "none");
	const at = await js<{ x: number; y: number }>(`(() => {
		window.pressed = window.escaped = 0;
		const target = document.querySelector("aside[data-coding-sidebar] [data-coding-rail-collapse]");
		target.addEventListener("click", () => pressed++);
		document.addEventListener("keydown", ({ key }) => { if (key === "Escape") escaped++; });
		const { x, y, width, height } = target.getBoundingClientRect();
		return { x: x + width / 2, y: y + height / 2 };
	})()`);
	await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...at });
	for (const type of ["mousePressed", "mouseReleased"])
		await browser.call("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
	assert.equal(await js("pressed"), 1, "a click reaches the page");
	await once(
		"something drawn",
		`${LAYER}.getContext("2d").getImageData(0, 0, ${LAYER}.width, ${LAYER}.height).data.some((one) => one > 0)`,
	);

	const menu = `document.querySelector("[data-wizards-bar-menu]")`;
	await js(`document.querySelector("aside[data-coding-sidebar]").dispatchEvent(
		new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 20, clientY: 500 }))`);
	await once("the menu", `${menu} !== null`);
	await key("Escape");
	await once("the menu closed", `${menu} === null`);
	assert.equal(await isOn(), true, "what is open closes first");
	const escaped = await js<number>("escaped");
	await key("Escape");
	await ended("the end by Escape");
	assert.equal(await js("escaped"), escaped, "that Escape is the play mode's own");
	assert.equal(await js(LEFT), before, "nothing is left");
	await key("Escape");
	assert.equal(await js("escaped"), escaped + 1, "the next one is the page's again");

	await start();
	await word();
	await ended("the end by the same word");
	await start();
	const motion = { features: [{ name: "prefers-reduced-motion", value: "reduce" }] };
	await browser.call("Emulation.setEmulatedMedia", motion);
	await ended("the end when motion is not wanted");
	await word();
	await rest(200);
	assert.equal(await isOn(), false, "and no start");
});
