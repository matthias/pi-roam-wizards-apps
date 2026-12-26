// What a person does on a page, in a test's browser.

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
	return { js, once, press, shows, type };
}
