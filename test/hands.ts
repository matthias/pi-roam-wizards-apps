// What a person does on a page, in a test's browser.

import { tmpdir } from "node:os";
import { setTimeout as pause } from "node:timers/promises";
import type { OpenedPage } from "@earendil-works/pi-roam/v1/testing";

/** The last `tag` whose whole text is `text`. */
export const saying = (tag: string, text: string) =>
	`[...document.querySelectorAll(${JSON.stringify(tag)})].findLast((e) => e.textContent.trim() === ${JSON.stringify(text)})`;

export function hands(page: () => OpenedPage) {
	const js = <T>(code: string) => page().browser.evaluate<T>(code);

	/** What `code` gives once it is truthy. */
	async function once<T>(what: string, code: string): Promise<T> {
		const end = Date.now() + 20_000;
		for (;;) {
			const now = await js<T>(code);
			if (now) return now;
			if (Date.now() > end) throw new Error(`never: ${what}\n${await js("document.body.innerText")}`);
			await pause(100);
		}
	}

	/** Presses the middle of what `find` gives, once it stands still. */
	async function press(what: string, find: string, button: "left" | "right" = "left"): Promise<void> {
		const at = `(() => { const e = ${find}; if (!e) return null; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return r.width === 0 ? null : [r.x + r.width / 2, r.y + r.height / 2]; })()`;
		let last = "";
		for (;;) {
			const now = await once<[number, number]>(what, at);
			if (JSON.stringify(now) === last) break;
			last = JSON.stringify(now);
			await pause(250);
		}
		const [x, y] = JSON.parse(last) as [number, number];
		for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
			await page().browser.call("Input.dispatchMouseEvent", { type, x, y, button, clickCount: 1 });
	}

	const shows = (text: string) => once(text, `document.body.innerText.includes(${JSON.stringify(text)})`);
	const type = (text: string) => page().browser.call("Input.insertText", { text });
	/** Fills in Pi's sheet for a new project: only its folder is asked for. */
	const makeInPi = async () => {
		await press(
			"the folder",
			`[...document.querySelectorAll("[role=dialog] button")].find((e) => /^Folder|Choose$/.test(e.textContent.trim()))`,
		);
		await once("the folder's field", 'document.activeElement?.matches("input")');
		await type(tmpdir());
		// The menu lists other rows until the machine has answered for the path: Enter before that takes none.
		await once(
			"the folder",
			`document.querySelector('[role=option][data-highlighted]:not([data-disabled], [aria-disabled=true])')?.textContent.startsWith(${JSON.stringify(`Use ${tmpdir()}`)})`,
		);
		await page().browser.call("Input.dispatchKeyEvent", {
			type: "keyDown",
			key: "Enter",
			code: "Enter",
			windowsVirtualKeyCode: 13,
		});
		await press(
			"Make",
			`${saying("[role=dialog] button", "Make")}?.closest("button:not([disabled], [aria-disabled=true])")`,
		);
		await once("the sheet gone", 'document.querySelector("[role=dialog]") === null');
	};
	return { js, makeInPi, once, press, shows, type };
}
