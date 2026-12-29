// The apps' pages in a real Pi, in a real browser (`CHROMIUM_BIN`, else the installed one): what is typed is kept
// without a Save, an issued invoice is locked, a right click asks about the field under it.

import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { DESKTOP } from "@earendil-works/pi-roam/v1/testing";
import { hands, saying } from "./hands.ts";
import { type AppName, openWorld, sampleRecords, type World } from "./world.ts";

let world: World;
before(async () => {
	world = await openWorld(DESKTOP);
});
after(() => world?.close());

const { js, makeInPi, once, press, shows, type } = hands(() => world.page);

const open = (app: AppName) => world.page.open(world.path(app));
const FIELD = `document.querySelector('[data-record^="block"] [data-field="title"] [contenteditable], [data-record^="block"] [data-field="title"] textarea, [data-record^="block"] [data-field="title"] input')`;

it("offers what an app without any records does", async () => {
	await open("time");
	await press("the menu", "document.querySelector('.wizards-app [aria-label=More]')");
	await shows("Bill time");
});

it("puts the title and the buttons into the window's top row", async () => {
	await open("contacts");
	const add = `document.querySelector('[aria-label="New contact"]')?.getBoundingClientRect()`;
	await once("the button up there", `${add}?.bottom <= 48`);
	const account = `document.querySelector('[data-title-bar-slot="end"]').getBoundingClientRect()`;
	assert.ok(await js<boolean>(`${add}.right <= ${account}.left`), "it keeps out of the account");
});

describe("an organization at work", () => {
	before(() => sampleRecords(world));

	it("keeps what is typed into an offer, without a Save", async () => {
		await open("offers");
		await press("the offer", saying("td", "Neue Website"));
		await press("a position's title", FIELD);
		await type("Kick-off ");
		await shows("Saving");
		await once("saved", 'document.querySelector(".wizards-app") && !document.body.innerText.includes("Saving")');
		await open("offers");
		await press("the offer", saying("td", "Neue Website"));
		await once(
			"the title again",
			`(${FIELD})?.textContent.includes("Kick-off") || (${FIELD})?.value?.includes("Kick-off")`,
		);
	});

	it("shows a record's head from edge to edge, and its title in the top row once that is scrolled away", async () => {
		const bar = `document.querySelector(".wizards-bar nav").textContent`;
		await once("the title in the head alone", `!${bar}.includes("Neue Website")`);
		const edges = (at: string) =>
			js<string>(
				`(({ left, right }) => [left, right].map(Math.round).join())(document.querySelector("${at}").getBoundingClientRect())`,
			);
		assert.equal(await edges(".wizards-band"), await edges("main main"));
		await js(
			`document.querySelectorAll(".wizards-page .overflow-y-auto").forEach((scroller) => { scroller.scrollTop = 400; })`,
		);
		await once("the title in the top row", `${bar}.includes("Neue Website")`);
		await js(
			`document.querySelectorAll(".wizards-page .overflow-y-auto").forEach((scroller) => { scroller.scrollTop = 0; })`,
		);
		await once("the head again", `!${bar}.includes("Neue Website")`);
	});

	it("asks about the field under a right click", async () => {
		await press(
			"the price",
			`document.querySelector('[data-record^="block"] [data-field="cost_per_item"]')`,
			"right",
		);
		await once("the panel", 'document.activeElement?.placeholder === "What should change?"');
		await once("marked", 'document.querySelector("[data-asked]")?.dataset.field === "cost_per_item"');
		await type("Halve it");
		await press("Send", 'document.querySelector("[aria-label=Send]")');
		await shows("Sent to Halve it");
		await press("Open", saying("button", "Open"));
		await shows("Halve it");
		await shows("· Price: 1.200,00");
	});

	it("asks about an input under a right click, and takes back what was typed in it", async () => {
		await open("contacts");
		await press("the contact", saying("td", "Alpenblick Hotels AG"));
		const phone = `document.querySelector('input[data-field="phone"]')`;
		await press("the phone", phone, "right");
		await once("the panel", 'document.activeElement?.placeholder === "What should change?"');
		await world.page.browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
		await once("closed", 'document.querySelector("[aria-label=Send]") === null');
		await press("the phone", phone);
		await type("0512 1234");
		await press("the menu", 'document.querySelector(".wizards-app [aria-label=More]")');
		await press("Last changes", saying("[role=menuitem]", "Last changes"));
		await press("Undo", 'document.querySelector("[aria-label=\\"Undo: Phone: – → 0512 1234\\"]")');
		await shows("Taken back: Phone: 0512 1234 → –");
		await once("the phone as before", `(${phone}).value === ""`);
	});

	describe("Cmd+K", () => {
		const ROWS = "[...document.querySelectorAll('[role=dialog] [role=option]')]";
		const row = (text: string) => `${ROWS}.find((e) => e.innerText.includes(${JSON.stringify(text)}))`;
		const search = async (words: string) => {
			await press("the search", "document.querySelector('[data-command-menu-button]')");
			await once("its field", "document.activeElement?.matches('[role=dialog] input')");
			await type(words);
		};

		it("finds the records of every app of the place, and opens them", async () => {
			await open("tasks");
			await search("Alpenblick");
			await press("the contact", row("Alpenblick Hotels AG"));
			await once("its page", "location.pathname.includes('/contacts/')");
			await search("Neue Website");
			await press("the offer", row("Neue Website"));
			await once("its page", "location.pathname.includes('/offers/')");
		});

		it("adds and imports from anywhere in the place", async () => {
			await open("tasks");
			await search("New offer");
			await press("the command", row("New offer"));
			await once("the offers", "location.pathname.endsWith('/offers')");
			await once(
				"what makes one",
				"document.querySelector('.wizards-portal[role=dialog], .wizards-portal [role=dialog]') !== null",
			);
			await open("tasks");
			await search("New contact");
			await press("the command", row("New contact"));
			await once("which kind", "document.querySelector('[data-slot=dropdown-menu-content]') !== null");
			await open("tasks");
			await search("Import contacts");
			await press("the command", row("Import contacts"));
			await shows("Drop a");
		});

		it("opens an app, and its settings", async () => {
			await open("tasks");
			await search("Contacts");
			await press("the app", `${ROWS}.find((e) => e.innerText.trim() === "Contacts")`);
			await once("the contacts", "location.pathname.endsWith('/contacts')");
			await search("Offers settings");
			await press("the command", row("Offers settings"));
			await once("the settings", "location.pathname.endsWith('/offers/settings')");
		});
	});

	it("is changed in place: a contact, and who works there", async () => {
		const [firm] = await world.change("contacts", [
			{ entity: "contact", set: { type: "organisation", legal_name: "Seehof KG" } },
			{
				entity: "contact",
				set: { type: "person", legal_name: "Ida Berger", first_name: "Ida", last_name: "Berger" },
			},
		]);
		assert.ok(firm);
		const show = async () => {
			await open("contacts");
			await press("the contact", saying("td", "Seehof KG"));
		};
		const city = "document.querySelector('input[data-field=\"address_city\"]')";
		await show();
		await press("the city", city);
		await type("Bregenz");
		await press("Add a person", saying("button", "Add Person"));
		await press(
			"the person",
			`[...document.querySelectorAll("[role=option]")].find((e) => e.innerText.includes("Ida Berger"))`,
		);
		const position = `document.querySelector('[data-record^="relation"] input[data-field="position"]')`;
		await press("the position", position);
		await type("Leitung");
		await pause(1500);
		await show();
		await once("the city again", `${city}?.value === "Bregenz"`);
		await once("the position again", `${position}?.value === "Leitung"`);
		await shows("Ida Berger");
	});

	it("shows what a contact has, what happened with it, and takes in another one", async () => {
		const [kept, gone] = await world.change("contacts", [
			{ entity: "contact", set: { type: "organisation", legal_name: "Traunsee GmbH", email: "a@traunsee.example" } },
			{ entity: "contact", set: { type: "organisation", legal_name: "Traunsee", email: "b@traunsee.example" } },
		]);
		await world.change("offers", [{ entity: "offer", set: { title: "Bootshaus", client_id: gone! } }]);
		const entries = Array.from({ length: 21 }, (_, nr) => ({
			addresses: ["b@traunsee.example"],
			kind: "email",
			direction: "in",
			at: `2026-12-01T10:${String(nr).padStart(2, "0")}:00Z`,
			title: `Mail ${nr}`,
			source: "mail",
			source_id: String(nr),
		}));
		await world.act("contacts", "log", undefined, { entries: JSON.stringify(entries) });

		await open("contacts");
		await press(
			"the contact",
			`[...document.querySelectorAll("td")].find((e) => e.innerText.includes("Traunsee GmbH"))`,
		);
		await press("Another phone", saying("button", "Another phone"));
		await once("its field", 'document.activeElement?.dataset.field === "value"');
		await type("0664 1234567");
		await once("saved", `!document.body.innerText.includes("Saving")`);
		await press("the menu", 'document.querySelector(".wizards-app [aria-label=More]")');
		await press("Merge", saying("[role=menuitem]", "Merge with another contact"));
		await press(
			"the other",
			`[...document.querySelectorAll("[role=dialog] button")].find((e) => e.innerText.startsWith("Traunsee"))`,
		);
		await press("Merge", saying("[role=dialog] button", "Merge"));
		await shows("“Traunsee” is part of “Traunsee GmbH” now.");

		await once(
			"the other's e-mail",
			`[...document.querySelectorAll("input")].some((e) => e.value === "b@traunsee.example")`,
		);
		await once("the phone", `[...document.querySelectorAll("input")].some((e) => e.value === "0664 1234567")`);
		await shows("Mail 20");
		assert.equal(await js(`document.querySelectorAll("[data-entry]").length`), 20);
		await press("Show more", saying("button", "Show more"));
		await shows("Mail 0");
		await press("the offer", `[...document.querySelectorAll("a")].find((e) => e.innerText.includes("Bootshaus"))`);
		await once("its page", "location.pathname.includes('/offers/')");
		await shows("Traunsee GmbH");
		assert.ok(kept);
	});

	it("issues an invoice after a yes, and shows it locked with its number", async () => {
		await world.change("organization", [
			{ entity: "profile", id: "only", set: { name: "engrd OG", address_city: "Wien" } },
		]);
		await open("invoices");
		await press("the invoice", saying("td", "Workshop Dezember"));
		await press("Issue", saying("button", "Issue invoice"));
		await shows("Issue this invoice?");
		await press("yes", saying("[role=alertdialog] button", "Issue invoice"));
		await shows(`re-${new Date().getFullYear()}-1000`);
		await shows("Mark paid");
		assert.equal(await js(`document.querySelectorAll(".wizards-app input:not([disabled])").length`), 0);
	});

	it("makes a project as Pi does, for one that was here before, and a task in it", async () => {
		await world.change("projects", [
			{ entity: "project", as: "fest", set: { title: "Sommerfest", subtitle: "Im Hof", timeplan_enabled: false } },
		]);
		await open("projects");
		await press("the project", saying("td", "Sommerfest"));
		await press("make it", saying("button", "Make it a project in Pi"));
		await makeInPi();
		await once("Pi's project", `${saying("nav a, nav button, aside a, a", "Sommerfest")} !== undefined`);
		await shows("Im Hof");
		await once("a chat's field", 'document.querySelector(".wizards-foot [data-coding-start-composer]") !== null');
		await shows("No general tasks yet");
		await press("Add task", saying("button", "Add task"));
		await once("the dialog", 'document.querySelector("[role=dialog]")?.contains(document.activeElement)');
		await type("Ort finden");
		await press("an agent", saying("[role=dialog] button", "Agent"));
		await press("Create task", saying("button", "Create Task"));
		await once(
			"the task on its card",
			`!document.querySelector("[role=dialog]") && ${saying("button, span, p", "Ort finden")} !== undefined`,
		);
		// The agent's chat starts in the project; it answers without being done, so the task waits for a person.
		await shows("Waiting for you");
		await press("the task", saying("button, span, p", "Ort finden"));
		// In its panel: the notice that the agent started has the same button, under the panel.
		await press("its chat", saying("[role=dialog] button", "Open chat"));
		await shows("Do this task: Ort finden");
		await once("its answer", "/^ok$/m.test(document.body.innerText)");
		await open("projects");
		await press("the project", saying("td", "Sommerfest"));
		await shows("Ort finden");
	});

	it("logs time typed with a comma, and bills it", async () => {
		const cell = (line: string, day: number) =>
			`[...document.querySelectorAll("tr")].findLast((e) => e.cells.length > 5 && e.innerText.includes(${JSON.stringify(line)}))?.cells[${day}].querySelector("input, button")`;
		// Bill time takes the month of today, and a week can lie in two.
		const today = ((new Date().getDay() + 6) % 7) + 1;
		await open("time");
		await press("today of the task", cell("Startseite entwerfen", today));
		await once("the hours", 'document.querySelector(".notes-popover")?.contains(document.activeElement)');
		await type("1,5");
		await press("elsewhere", saying("span, h1, h2, a", "Time Tracking"));
		await once("the hours in the cell", `${cell("Startseite entwerfen", today)}?.value === "1.5"`);
		await press("the menu", "document.querySelector('.wizards-app [aria-label=More]')");
		await press("Bill time", saying("[role=menuitem]", "Bill time"));
		await press("the client", 'document.querySelector("[role=dialog] [role=combobox]")');
		await press("Müller", saying("[role=option]", "Müller Möbel GmbH"));
		await press("Create draft", saying("button", "Create draft"));
		await shows("Phase subtotal");
		await open("time");
		await once("the billed hours locked", `${cell("Startseite entwerfen", today)}?.disabled`);
	});

	for (const [app, title] of [
		["offers", "Neue Website"],
		["invoices", "Workshop Dezember"],
	] as const)
		it(`writes amounts in the language shown: ${app}`, async () => {
			await open(app);
			await press("the record", saying("td", title));
			// Amounts by their separators: 1,200.00 in English, 1.200,00 in German.
			const written = (thousands: string, decimals: string) =>
				`/\\d\\${thousands}\\d{3}(\\${decimals}\\d\\d)?(?!\\d)/.test(document.querySelector(".wizards-app").innerText)`;
			await once("English amounts", written(",", "."));
			assert.equal(await js(written(".", ",")), false, "none in German");
			await js(`document.documentElement.lang = "de"`);
			await once("German amounts", written(".", ","));
			assert.equal(await js(written(",", ".")), false, "none in English");
		});
});

describe("knowledge", () => {
	it("makes a page of a PDF, and finds the passage that answers a question", async () => {
		await open("knowledge");
		await shows("What should your team know?");
		await press("Upload", saying("button", "UploadDocuments and whole folders"));
		await once("the files' input", `document.querySelector('input[type="file"]') !== null`);
		const pdf = (await readFile(new URL("./contract.pdf", import.meta.url))).toString("base64");
		await js(`(() => {
			const bytes = Uint8Array.from(atob(${JSON.stringify(pdf)}), (c) => c.charCodeAt(0));
			const given = new DataTransfer();
			given.items.add(new File([bytes], "Wartungsvertrag.pdf", { type: "application/pdf" }));
			const input = document.querySelector('input[type="file"]');
			input.files = given.files;
			input.dispatchEvent(new Event("change", { bubbles: true }));
		})()`);
		await shows("Gültig für alle Räder");
		await press("the search", 'document.querySelector(".wizards-app nav button")');
		await once("its field", `document.activeElement?.placeholder === "Search or ask"`);
		await type("Wie schnell ist die Reaktionszeit?");
		await shows("innerhalb von 36 Stunden");
		await press(
			"the passage",
			`[...document.querySelectorAll('[role="option"]')].find((e) => e.innerText.includes("36 Stunden"))`,
		);
		await once("the page's text", `document.querySelector(".tiptap-rich-editor")?.innerText.includes("189 Euro")`);
	});

	it("fills a folder with one on the machine, and follows what changes there", async () => {
		const folder = join(world.page.server.home, "Handbuch");
		await mkdir(join(folder, "Montage"), { recursive: true });
		await writeFile(join(folder, "Montage", "Tische.md"), "# Tische\n\nZu zweit tragen.");
		await writeFile(join(folder, "Alt.txt"), "Gilt nicht mehr.");
		await open("knowledge");
		await press("Add", `document.querySelector('.wizards-app button[aria-label="Add"]')`);
		await press("a folder", saying("[data-slot=dialog-content] nav button", "Folder on a computer"));
		await press("the folder", saying("[data-slot=dialog-content] button", "Handbuch"));
		await press("Use it", saying("[data-slot=dialog-content] button", "Use ~/Handbuch"));
		await shows("Last read");
		await shows("Alt");
		await rm(join(folder, "Alt.txt"));
		await writeFile(join(folder, "Montage", "Tische.md"), "# Tische\n\nZu dritt tragen, immer.");
		await press("Read now", saying("button", "Read now"));
		await once("the file gone", `!document.querySelector(".wizards-app").innerText.includes("Gilt nicht mehr")`);
		await press("Montage", saying('[data-record^="page"] a', "Montage"));
		await press("Tische", saying('[data-record^="page"] a', "Tische"));
		await shows("Zu dritt tragen, immer.");
		await press("take over", saying("button", "Make it your own page"));
		await once("one's own", `document.querySelector('.tiptap[contenteditable="true"]') !== null`);
	});
});

describe("the organization at a glance", () => {
	it("counts what a part holds, and leads to it", async () => {
		await world.change("organization", [{ entity: "fact", set: { label: "Lieferzeit", value: "Zwei Wochen" } }]);
		await open("organization");
		await once("the fact", `document.querySelector('[data-part="info"]')?.innerText.includes("Zwei Wochen")`);
		await once("Knowledge beside it", `document.querySelector('[data-part="knowledge"]') !== null`);
		await press("Info", `document.querySelector('[data-part="info"]')`);
		await once("its page", `document.querySelector('[data-record^="fact"]') !== null`);
	});
});

describe("the organization's own tables", () => {
	it("keeps what is typed into a cell, as its column takes it", async () => {
		await open("organization");
		await press("Data", saying("a", "Data"));
		await press("Table", saying("button", "Table"));
		await press("a new column", `document.querySelector('button[aria-label="Add a column"]')`);
		await press("its menu", `document.querySelector('button[aria-label="Column Column 2"]')`);
		await press("Number", saying("button", "Number"));
		await once("a number's cell", `document.querySelector('tbody input[inputmode="decimal"]') !== null`);
		await js("document.activeElement.blur()");
		await world.page.browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
		await press("the cell", `document.querySelector('tbody input[inputmode="decimal"]')`);
		await type("1.200,5");
		await press("another cell", `document.querySelector("tbody textarea")`);
		await once("the number", `document.querySelector('tbody input[inputmode="decimal"]').value === "1200,5"`);
	});
});

describe("what is already written", () => {
	const saved = () =>
		once("saved", 'document.querySelector(".wizards-app") && !document.body.innerText.includes("Saving")');
	/** Types over the whole text of a field, where it stands. */
	const over = async (what: string, find: string, text: string) => {
		await press(what, find);
		await once(`${what} in hand`, `${find} === document.activeElement`);
		await js("document.activeElement.select()");
		await type(text);
		await once(`${what} typed`, `${find}.value === ${JSON.stringify(text)}`);
		await pause(1500);
		await saved();
	};

	it("is changed in place: a page of a PDF", async () => {
		await open("knowledge");
		const page = `[...document.querySelectorAll('[data-record^="page"] a')].find((e) => e.innerText.includes("Wartungsvertrag"))`;
		await press("the page", page);
		await press(
			"a line of it",
			`[...document.querySelectorAll(".tiptap p")].find((e) => e.innerText.includes("189"))`,
		);
		await type("Neu ab Januar ");
		await pause(2500);
		await saved();
		await open("knowledge");
		await press("the page again", page);
		await once("the words typed", `document.querySelector(".tiptap")?.innerText.includes("Neu ab Januar")`);
	});

	it("is changed in place: the voice and a colour", async () => {
		const [color, voice] = await world.change("organization", [
			{ entity: "color", set: { name: "Orange", value: "#e0531b" } },
			{ entity: "voice", set: { title: "Ton", text: "Per Du." } },
		]);
		const field = (id: string, name: string) =>
			`document.querySelector('[data-record*="${id}"] :is(input:not([type="color"]), textarea)[data-field="${name}"]')`;
		const brand = async () => {
			await open("organization");
			await press("Brand", saying("a", "Brand"));
		};
		await brand();
		await over("the colour", field(color!, "value"), "#0055aa");
		await over("the voice", field(voice!, "text"), "Per Sie, kurz.");
		await brand();
		await once("the colour again", `${field(color!, "value")}?.value === "#0055aa"`);
		await once("the voice again", `${field(voice!, "text")}?.value === "Per Sie, kurz."`);
	});
});
