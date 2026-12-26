// Two people on one contact: each sees what the other changes while typing, and nobody's words are lost.

import assert from "node:assert/strict";
import { after, before, it } from "node:test";
import { DESKTOP } from "@earendil-works/pi-roam/v1/testing";
import { openWorld, sampleRecords, type World } from "./world.ts";

let world: World;
before(async () => {
	world = await openWorld(DESKTOP, "light", "editor");
});
after(() => world?.close());

const js = <T>(code: string) => world.page.browser.evaluate<T>(code);
async function once<T>(what: string, code: string): Promise<T> {
	const end = Date.now() + 20_000;
	for (;;) {
		const now = await js<T>(code);
		if (now) return now;
		if (Date.now() > end) throw new Error(`never: ${what}\n${await js("document.body.innerText")}`);
		await new Promise((done) => setTimeout(done, 100));
	}
}
const press = async (tag: string, text: string) =>
	once(
		text,
		`(() => { const e = [...document.querySelectorAll(${JSON.stringify(tag)})].findLast((e) => e.textContent.trim() === ${JSON.stringify(text)}); e?.click(); return e !== undefined; })()`,
	);
const input = (field: string) => `document.querySelector('input[data-field="${field}"]')`;

it("keeps what both type into one contact", async () => {
	await sampleRecords(world);
	const [id] = await world.change("contacts", [
		{ entity: "contact", set: { type: "organisation", legal_name: "Zwei GmbH", phone: "1" } },
	]);
	await world.page.open(world.path("contacts"));
	await press("td", "Zwei GmbH");
	await once("the phone", `${input("phone")}?.value === "1"`);

	await js(`${input("email")}.focus()`);
	await world.page.browser.call("Input.insertText", { text: "vera@" });
	const start = Date.now();
	await world.change("contacts", [{ entity: "contact", id: id!, set: { phone: "2" } }]);
	await once("the owner's phone", `${input("phone")}.value === "2"`);
	assert.ok(Date.now() - start < 3_000);
	assert.equal(await js(`document.activeElement === ${input("email")}`), true);
	await world.page.browser.call("Input.insertText", { text: "zwei.example" });
	await once("both", `${input("email")}.value === "vera@zwei.example" && ${input("phone")}.value === "2"`);

	await once("the menu", '!!document.querySelector(".wizards-app [aria-label=More]")');
	await js('document.querySelector(".wizards-app [aria-label=More]").click()');
	const changes =
		'[...document.querySelectorAll("[role=menuitem]")].find((item) => item.innerText.trim() === "Last changes")';
	await once("the changes", `${changes} !== undefined`);
	await js(`${changes}.click()`);
	await once(
		"whose",
		'document.body.innerText.includes("Phone: 1 → 2") && document.body.innerText.includes("Vera ·")',
	);
});
