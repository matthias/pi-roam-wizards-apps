// Tables brought into the apps: what the columns and cells mean, what is there already, and the dialog on the page.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DESKTOP } from "@earendil-works/pi-roam/v1/testing";
import writeExcel from "write-excel-file/node";
import type { Plain, Who } from "../kit/define.ts";
import { dayIn, hoursIn, timeIn } from "../logic/import.ts";
import { TASK_TABLE } from "../logic/import-tasks.ts";
import { TIME_TABLE } from "../logic/import-time.ts";
import { contactsApp } from "../plugins/contacts/app.ts";
import { projectsApp } from "../plugins/projects/app.ts";
import { tasksApp } from "../plugins/tasks/app.ts";
import { timeApp } from "../plugins/time/app.ts";
import { hands, saying } from "./hands.ts";
import { ANN, Office } from "./office.ts";
import { openWorld } from "./world.ts";

const office = () => new Office([contactsApp, projectsApp, tasksApp, timeApp]);
const bring = (at: Office, app: string, table: string, input: Record<string, Plain> = {}, who: Who = ANN) =>
	at.act(app, who, { action: "import_table", input: { table, ...input } });
const rows = async (at: Office, app: string, entity: string) => (await at.find(app, { entity })).rows;

/** A client, and a project of theirs with a phase and a task. */
async function busy() {
	const at = office();
	await at.change("contacts", ANN, [
		{ entity: "contact", as: "c1", set: { type: "organisation", legal_name: "Müller GmbH" } },
		{ entity: "contact", as: "c2", set: { type: "person", first_name: "Eva", last_name: "Groß" } },
	]);
	await at.change("projects", ANN, [
		{ entity: "project", as: "p1", set: { title: "Website", client_id: "c1" } },
		{ entity: "phase", as: "f1", set: { project_id: "p1", title: "Konzept" } },
	]);
	await at.change("tasks", ANN, [{ entity: "task", as: "t1", set: { title: "Skizze", project_id: "p1" } }]);
	return at;
}

describe("cells", () => {
	it("reads days, hours and times as people and programs write them", () => {
		assert.equal(dayIn("3.4.2026"), "2026-04-03");
		assert.equal(dayIn("2026-04-03T10:00:00Z"), "2026-04-03");
		assert.equal(dayIn("31.2.2026"), undefined);
		assert.equal(dayIn("03/04/2026"), undefined);
		assert.equal(dayIn("03/04/2026", "month"), "2026-03-04");
		assert.deepEqual(
			["1,5", "1.5 h", "1:30", "01:30:00", "1h 30m", "90 min"].map(hoursIn),
			[1.5, 1.5, 1.5, 1.5, 1.5, 1.5],
		);
		assert.equal(hoursIn("viel"), undefined);
		assert.deepEqual(["9:05", "09:05:30", "9:05 PM", "12:00 AM", "25:00"].map(timeIn), [
			"09:05",
			"09:05",
			"21:05",
			"00:00",
			undefined,
		]);
	});

	it("knows the columns of other programs", () => {
		assert.deepEqual(
			TIME_TABLE.columnsOf(
				"User;Email;Client;Project;Task;Description;Billable;Start date;Start time;End date;End time;Duration".split(
					";",
				),
			),
			{
				User: "person",
				Project: "project",
				Task: "task",
				Description: "notes",
				Billable: "billable",
				"Start date": "date",
				"Start time": "start_time",
				"End time": "end_time",
				Duration: "hours",
			},
		);
		assert.deepEqual(
			TASK_TABLE.columnsOf("Task ID;Completed At;Name;Assignee;Assignee Email;Due Date;Notes;Projects".split(";")),
			{
				"Completed At": "status",
				Name: "title",
				Assignee: "assignee",
				"Due Date": "due_date",
				Notes: "description",
				Projects: "project",
			},
		);
	});
});

describe("a table", () => {
	it("becomes projects, once, and leaves out what it can't read", async () => {
		const at = await busy();
		const table =
			"Projekt;Kunde;Beginn;Ende\nWebsite;Müller GmbH;;\nShop;muller gmbh;1.2.2027;30.4.2027\nApp;Unbekannt AG;;\nMesse;;morgen;";
		const look = await at.look("projects", "import_table", { table });
		assert.partialDeepStrictEqual(look, {
			made: 2,
			there: 1,
			unknown: { client: ["Unbekannt AG"] },
			left: [{ line: 5, why: { en: '"morgen" is no clear date' } }],
		});
		assert.equal((await rows(at, "projects", "project")).length, 1);
		const { set } = await bring(at, "projects", table);
		assert.partialDeepStrictEqual(
			(await rows(at, "projects", "project")).find(({ title }) => title === "Shop"),
			{ client_id: "c1", start_date: "2027-02-01", end_date: "2027-04-30" },
		);
		await bring(at, "projects", table);
		assert.equal((await rows(at, "projects", "project")).length, 3);
		await at.undo("projects", ANN, set);
		assert.equal((await rows(at, "projects", "project")).length, 1);
	});

	it("becomes tasks with their status, project, phase and person", async () => {
		const at = await busy();
		const table =
			"Aufgabe;Status;Priorität;Zuständig;Fällig;Projekt;Phase;Aufwand\nTexte;In Bearbeitung;Hoch;Eva Groß;12/31/2026;Website;Konzept;1,5\nFotos;Erledigt;;Ann;01/02/2027;;;\nSkizze;;;;;Website;;\nDruck;Vielleicht;;Bob;;;;";
		const { note } = await bring(at, "tasks", table);
		assert.match(
			note!,
			/^Made 3, filled in 0, 1 were there. Not found, status: Vielleicht. Not found, assignee: Bob/,
		);
		const tasks = await rows(at, "tasks", "task");
		const task = (title: string) => tasks.find((row) => row.title === title);
		assert.partialDeepStrictEqual(task("Texte"), {
			status: "in_progress",
			priority: "high",
			assignee_id: "c2",
			assignee_kind: "person",
			due_date: "2026-12-31",
			project_id: "p1",
			phase_id: "f1",
			hours: 1.5,
		});
		assert.partialDeepStrictEqual(task("Fotos"), { status: "done", assignee_id: "ann", due_date: "2027-01-02" });
		assert.partialDeepStrictEqual(task("Druck"), { status: "todo", assignee_id: null });
	});

	it("becomes time entries; what has no record stays as text, a stranger's lines are left out", async () => {
		const at = await busy();
		const table =
			"Datum,Von,Bis,Mitarbeiter,Projekt,Aufgabe,Notiz,Verrechenbar\n3.12.2026,22:30,0:15,Eva Groß,Website,Skizze,,ja\n4.12.2026,9:00,10:00,,Büro,Ablage,Ordner,nein\n4.12.2026,9:00,10:00,Bob,,,,";
		const { note } = await bring(at, "time", table);
		assert.match(note!, /^Made 2, .*Left out 1 lines: 4 /);
		const [office_, sketch] = await rows(at, "time", "entry");
		assert.partialDeepStrictEqual(sketch, {
			hours: 1.75,
			start_time: "22:30",
			person_id: "c2",
			project_id: "p1",
			task_id: "t1",
			billable: true,
		});
		assert.partialDeepStrictEqual(office_, {
			person_id: "ann",
			manual_project_title: "Büro",
			manual_task_title: "Ablage",
			billable: false,
		});
		await bring(at, "time", table);
		assert.equal((await rows(at, "time", "entry")).length, 2);
		// Bob signs in here; his id is known to whoever imports.
		await bring(at, "time", table, { people: '{"Bob":"ann"}' });
		assert.equal((await rows(at, "time", "entry")).length, 3);
	});

	it("is refused without the columns that count", async () => {
		await assert.rejects(bring(office(), "tasks", "Farbe;Größe\nrot;1"), /task's title/);
		await assert.rejects(bring(office(), "time", "Datum;Notiz\n1.1.2026;x"), /the hours/);
	});
});

it("is brought in on the page: a file, its columns, a try before, and an undo", async () => {
	const world = await openWorld(DESKTOP);
	try {
		const { press, shows, once, js, type } = hands(() => world.page);
		const drop = async (name: string, bytes: Uint8Array) => {
			await press("New", `document.querySelector('[aria-label="New contact"]')`);
			await press("Import", saying("[role=menuitem]", "Import"));
			await shows("Drop a file here");
			await js(`(() => {
				const data = new DataTransfer();
				data.items.add(new File([Uint8Array.from(atob("${Buffer.from(bytes).toString("base64")}"), (c) => c.charCodeAt(0))], "${name}"));
				[...document.querySelectorAll("[role=dialog] span")].find((e) => e.textContent === "Drop a file here").parentElement
					.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data }));
			})()`);
		};
		await world.page.open(world.path("contacts"));
		const excel = await writeExcel([
			[{ value: "Kd-Name" }, { value: "Ort" }, { value: "Umsatz" }],
			[{ value: "Seehof KG" }, { value: "Bregenz" }, { value: 12, type: Number }],
			[{ value: "Alm GmbH" }, { value: "Lech" }, { value: 7, type: Number }],
		]).toBuffer();
		await drop("Kunden.xlsx", excel);
		await shows("A column has to name the company or the person.");
		await press("the field", `document.querySelector('[aria-label="Kd-Name: Becomes"]')`);
		await press("Company", saying("[role=option]", "Company"));
		await shows("2 new records");
		await press("Import 2", saying("button", "Import 2"));
		await shows("2 records imported");
		await once("on the list", `${saying("td", "Seehof KG")} !== undefined`);
		await press("Undo", saying("button", "Undo"));
		await once("gone", `${saying("td", "Seehof KG")} === undefined`);

		await world.page.open(world.path("tasks"));
		await press("the menu", "document.querySelector('[aria-label=\"More ways to add\"]')");
		await press("Import", saying("[role=menuitem]", "Import"));
		await press("the text", 'document.querySelector("[role=dialog] textarea")');
		await type("Aufgabe\tStatus\tProjekt\nFotos\tErledigt\tMesse\nTexte\t\t");
		await press("Continue", saying("button", "Continue"));
		await shows("Project not found (left empty): Messe");
		await press("Import 2", saying("button", "Import 2"));
		await shows("2 records imported");
		await shows("Fotos");
	} finally {
		await world.close();
	}
});
