// The apps in a real Pi with an agent on a faux model: it keeps a contact, reads it back, takes a change back; what it
// wrote is in the records.

import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import {
	owner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
	thingsStore,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { OrganizationPlace } from "../plugins/setup/contract.ts";
import { installed } from "./installed.ts";

const ROOT = installed();

let t: TestServer;
let h: TestHarness;
beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	h = await testHarness(t, { plugins: [ROOT] }, context);
});
afterEach(async () => {
	try {
		await h?.close(context);
	} finally {
		await t?.close(context);
	}
});

/** Runs `code` as the agent's script; what it returned. */
async function script(code: string): Promise<Record<string, unknown>> {
	h.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("Done.")]),
	]);
	assert.equal((await h.ask("Go.", context)).status, "done");
	const { text, isError } = h.results().at(-1)!;
	assert.equal(isError, false, text);
	return JSON.parse(text.slice(text.indexOf("{")));
}

it("keeps contacts, and takes a change back", async () => {
	const found = await script(`
		const { thing } = await tools.wizards__contacts__app__make({});
		const made = await tools.wizards__contacts__app__change({ thing, changes: [{ entity: "contact", set: { legal_name: "Müller GmbH", phone: "1" } }] });
		const id = made.ids[0];
		const { set } = await tools.wizards__contacts__app__change({ thing, changes: [{ entity: "contact", id, set: { phone: "2" } }] });
		const changed = await tools.wizards__contacts__app__read({ thing, entity: "contact", id });
		await tools.wizards__contacts__app__undo({ thing, set });
		const back = await tools.wizards__contacts__app__find({ thing, query: { entity: "contact", search: "muller" } });
		return { changed: changed.row.phone, back: back.rows[0].phone, who: changed.history[0].whoKind };
	`);
	assert.deepEqual(found, { changed: "2", back: "1", who: "agent" });
});

it("fills a table, and finds the passage that answers", async () => {
	const found = await script(`
		const { thing } = await tools.wizards__organization__app__make({});
		const table = await tools.wizards__organization__app__act({ thing, action: "make_table", input: { title: "Lager", columns: [{ name: "Teil" }, { name: "Menge", type: "number" }], rows: [{ Teil: "Kurbel", Menge: 4 }] } });
		await tools.wizards__organization__app__act({ thing, action: "put_rows", id: table.id, input: { rows: JSON.stringify([{ Teil: "Kette", Menge: "7,5" }]) } });
		const rows = await tools.wizards__organization__app__look({ thing, look: "table", input: { table: table.id, sort: "-Menge" } });
		const wiki = (await tools.wizards__knowledge__app__make({})).thing;
		await tools.wizards__knowledge__app__change({ thing: wiki, changes: [{ entity: "page", as: "p", set: { title: "Lager" } }, { entity: "page", set: { title: "Versand", parent_id: "p", text: "Wir liefern in drei Tagen." } }] });
		const passages = await tools.wizards__knowledge__app__look({ thing: wiki, look: "search", input: { question: "Wie lange dauert die Lieferung?" } });
		return { rows: rows.found.rows.map(({ cells }) => cells.Menge), page: passages.found[0]?.title, path: passages.found[0]?.path };
	`);
	assert.deepEqual(found, { rows: [7.5, 4], page: "Versand", path: "Lager" });
});

it("makes no second Contacts where another place has them", async () => {
	const store = await thingsStore(t.host, context);
	const by = { kind: "person", person: (await owner(t, context)).person } as const;
	await store.makeWorkspace(
		{ kind: OrganizationPlace.name, workspace: store.pi, name: "Office", input: {}, by },
		context,
	);
	const { why } = await script(`
		try { await tools.wizards__contacts__app__make({}); } catch (error) { return { why: String(error) }; }
		return { why: "" };
	`);
	assert.match(String(why), /already in another place/);
});

it("finds the skill of an app, and reads its steps", async () => {
	const found = await script(`
		const { thing } = await tools.wizards__setup__app__make({});
		const { steps } = await tools.wizards__setup__app__skill({ name: "set-up-organization" });
		const contacts = await tools.wizards__contacts__app__skill({ name: "import-contacts" });
		await tools.wizards__setup__app__change({ thing, changes: [{ entity: "source", set: { title: "Preise.pdf", text: "x".repeat(30000) } }] });
		const [source] = await tools.wizards__setup__app__look({ thing, look: "sources" }).then(({ found }) => found);
		const part = (await tools.wizards__setup__app__look({ thing, look: "text", input: { source: source.id } })).found;
		return { begins: steps.slice(0, 24), contacts: contacts.steps.includes("import_table"), goes: source.goes, next: part.next };
	`);
	assert.deepEqual(found, { begins: "# Set up an organization", contacts: true, goes: "knowledge", next: 20_000 });
});

it("reads and changes a record it has as a thing", async () => {
	const found = await script(`
		const { thing } = await tools.wizards__tasks__app__make({});
		await tools.wizards__tasks__app__change({ thing, changes: [{ entity: "task", set: { title: "Anrufen" } }] });
		let one;
		for (let nr = 0; one === undefined && nr < 200; nr++)
			one = (await tools.pi__things__workspace__things({ kind: "wizards__tasks__task" }))[0];
		await tools.wizards__tasks__task__change({ thing: one.thing, set: { title: "Schreiben" } });
		const { row } = await tools.wizards__tasks__task__read({ thing: one.thing });
		const again = await tools.wizards__tasks__app__read({ thing, entity: "task", id: row.id });
		return { name: one.name, title: again.row.title };
	`);
	assert.deepEqual(found, { name: "Anrufen", title: "Schreiben" });
});
