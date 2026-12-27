// The records of the apps: searches, changes, history, undo, numbers, and what one app reads of another.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { beforeEach, describe, it } from "node:test";
import type { App, Who } from "../kit/define.ts";
import { textOf } from "../kit/text.ts";
import { printable } from "../logic/commercial/rich.ts";
import { tableOf } from "../logic/csv.ts";
import { contactsApp } from "../plugins/contacts/app.ts";
import { invoicesApp } from "../plugins/invoices/app.ts";
import { knowledgeApp } from "../plugins/knowledge/app.ts";
import { offersApp } from "../plugins/offers/app.ts";
import { organizationApp } from "../plugins/organization/app.ts";
import { projectsApp } from "../plugins/projects/app.ts";
import { tasksApp } from "../plugins/tasks/app.ts";
import { timeApp } from "../plugins/time/app.ts";
import { ANN, Office, Shelf } from "./office.ts";

const APPS = [organizationApp, contactsApp, offersApp, invoicesApp, projectsApp, tasksApp, timeApp, knowledgeApp];
let company: Office;

beforeEach(() => {
	company = new Office(APPS);
});

const make = async (set: Record<string, string>) =>
	(await company.change("contacts", ANN, [{ entity: "contact", set }])).ids[0]!;
const works = (from: string, to: string) =>
	company.change("contacts", ANN, [{ entity: "relation", set: { from_contact_id: from, to_contact_id: to } }]);
const contact = async (id: string) => (await company.record("contacts", "contact", id))!.row;

describe("an app's records", () => {
	it("finds a contact without its accents, and names the company a person works at", async () => {
		const firm = await make({ legal_name: "Müller GmbH" });
		await make({ first_name: "Eva", last_name: "Groß", type: "person" });
		assert.equal((await company.find("contacts", { entity: "contact", search: "muller" })).total, 1);
		const [eva] = (await company.find("contacts", { entity: "contact", search: "gross" })).rows;
		await works(String(eva!.id), firm);
		const [at] = (await company.find("contacts", { entity: "relation" })).rows;
		assert.equal(at!.to_contact_id_title, "Müller GmbH");
		assert.equal(eva!.display_name, "Eva Groß");
		assert.deepEqual(company.told, ["contacts", "contacts", "contacts"]);
	});

	it("keeps all of a change or nothing", async () => {
		await assert.rejects(
			company.change("contacts", ANN, [
				{ entity: "contact", set: { legal_name: "One" } },
				{ entity: "contact", set: { legal_name: "Two", type: "ghost" } },
			]),
			/one of: organisation, person/,
		);
		assert.equal((await company.find("contacts", { entity: "contact" })).total, 0);
		assert.equal(company.told.length, 0);
	});

	it("takes a change back, and refuses once a later one stands on it", async () => {
		const id = await make({ legal_name: "Ada", phone: "1" });
		const first = await company.change("contacts", ANN, [{ entity: "contact", id, set: { phone: "2" } }]);
		const other = await company.change("contacts", ANN, [{ entity: "contact", id, set: { address_city: "Graz" } }]);
		await company.undo("contacts", ANN, first.set);
		assert.equal((await contact(id)).phone, "1");
		assert.equal((await contact(id)).address_city, "Graz");
		await company.change("contacts", ANN, [{ entity: "contact", id, set: { address_city: "Wien" } }]);
		await assert.rejects(company.undo("contacts", ANN, other.set), /changed again since/);
		await assert.rejects(company.undo("contacts", ANN, first.set), /taken back already/);
	});

	it("brings a deleted record back under its id", async () => {
		const id = await make({ legal_name: "Ada" });
		const { set } = await company.change("contacts", ANN, [{ entity: "contact", id, remove: true }]);
		assert.equal(await company.record("contacts", "contact", id), null);
		await company.undo("contacts", ANN, set);
		assert.equal((await contact(id)).display_name, "Ada");
	});

	it("doesn't delete what is used", async () => {
		const firm = await make({ legal_name: "Firm" });
		await works(await make({ legal_name: "Eva" }), firm);
		await assert.rejects(
			company.change("contacts", ANN, [{ entity: "contact", id: firm, remove: true }]),
			/still used/,
		);
	});

	it("deletes a project, keeps its tasks and the name of what time was spent on", async () => {
		const write = async (app: string, entity: string, set: Record<string, string | number>) =>
			(await company.change(app, ANN, [{ entity, set }])).ids[0]!;
		const project = await write("projects", "project", { title: "Site" });
		const phase = await write("projects", "phase", { project_id: project, title: "Draft" });
		const task = await write("tasks", "task", { title: "Write", project_id: project, phase_id: phase });
		const at = async () => {
			const { row } = (await company.record("tasks", "task", task))!;
			return [row.project_id, row.phase_id];
		};
		const { set } = await company.change("projects", ANN, [{ entity: "project", id: project, remove: true }]);
		assert.deepEqual(await at(), [null, null]);
		await company.undo("projects", ANN, set);
		assert.deepEqual(await at(), [project, phase]);
		const eva = await make({ first_name: "Eva", type: "person" });
		await write("time", "entry", { person_id: eva, project_id: project, date: "2027-01-04", hours: 1 });
		await company.change("projects", ANN, [{ entity: "project", id: project, remove: true }]);
		const [booked] = (await company.find("time", { entity: "entry" })).rows;
		assert.deepEqual([booked!.project_id_title, booked!.work], ["Site", "Site"]);
	});

	it("doesn't overwrite what someone changed while another person typed", async () => {
		const id = await make({ legal_name: "Ada", phone: "1" });
		await company.change("contacts", ANN, [{ entity: "contact", id, set: { phone: "2" }, was: { phone: "1" } }]);
		await assert.rejects(
			company.change("contacts", ANN, [{ entity: "contact", id, set: { phone: "3" }, was: { phone: "1" } }]),
			/meanwhile: it is "2"/,
		);
	});

	it("has one company, with what it starts with", async () => {
		await company.change("organization", ANN, [
			{ entity: "profile", id: "only", set: { name: "wizards" } },
			{ entity: "commercial", id: "only", set: { currency: "CHF" } },
		]);
		const { row } = (await company.record("organization", "profile", "only"))!;
		assert.equal(row.name, "wizards");
		const pricing = (await company.record("organization", "commercial", "only"))!.row;
		assert.deepEqual([pricing.currency, pricing.number_locale], ["CHF", "de-DE"]);
	});

	it("writes one after the other when many write at once", async () => {
		await Promise.all(Array.from({ length: 30 }, (_, at) => make({ legal_name: `C${at}` })));
		assert.equal((await company.find("contacts", { entity: "contact" })).total, 30);
	});

	it("reads what was kept before, and adds the fields an update brings", async () => {
		const shelves = new Map([["contacts", new Shelf()]]);
		await new Office([contactsApp], new Set(), shelves).change("contacts", ANN, [
			{ entity: "contact", set: { legal_name: "Ada" } },
		]);
		const { contact: entity } = contactsApp.entities;
		const updated: App = {
			...contactsApp,
			entities: {
				...contactsApp.entities,
				contact: {
					...entity!,
					fields: { ...entity!.fields, birthday: { type: "date", label: { en: "Birthday", de: "Geburtstag" } } },
				},
			},
		};
		const later = new Office([updated], new Set(), shelves);
		const [ada] = (await later.find("contacts", { entity: "contact" })).rows;
		assert.deepEqual([ada!.display_name, ada!.birthday], ["Ada", null]);
		assert.equal((await later.record("contacts", "contact", String(ada!.id)))!.history.length, 1);
	});

	it("numbers an offer, copies its recipient, counts it, and keeps its versions", async () => {
		const client = await make({ legal_name: "Müller GmbH", address_city: "Wien", address_zip: "1010" });
		const { ids } = await company.change("offers", ANN, [
			{ entity: "offer", as: "o1", set: { title: "Website", client_id: client } },
			{
				entity: "block",
				as: "b1",
				set: { offer_id: "o1", title: "Design", amount: 2.5, cost_per_item: 900, tax: 20 },
			},
			{ entity: "block", set: { offer_id: "o1", title: "Logo", amount: 1, cost_per_item: 99.99, parent_id: "b1" } },
		]);
		const offer = async (id: string) => (await company.record("offers", "offer", id))!;
		const { row } = await offer(ids[0]!);
		assert.match(String(row.offer_number), /^ang-\d{4}-1000$/);
		assert.deepEqual([row.recipient_name, row.recipient_address], ["Müller GmbH", "1010 Wien"]);
		assert.deepEqual([row.net, row.tax, row.gross], [2349.99, 470, 2819.99]);
		const { id } = await company.act("offers", ANN, { action: "new_version", id: "o1" });
		const second = await offer(id);
		assert.deepEqual([second.row.version_number, second.row.gross, second.row.parent_offer_id], [2, 2819.99, "o1"]);
		const [design, logo] = second.children[0]!.rows;
		assert.equal(logo!.parent_id, design!.id);
		const { set } = await company.change("offers", ANN, [{ entity: "offer", id, set: { status: "ready" } }]);
		assert.equal((await offer(id)).row.approved_by_name, "Ann");
		await company.undo("offers", ANN, set);
		assert.equal((await offer(id)).row.approved_at, null);
		assert.equal((await company.find("offers", { entity: "contacts.contact" })).total, 1);
		await assert.rejects(company.find("contacts", { entity: "tasks.task" }), /There is no/);
	});

	it("counts a position's own tax rate, and shows it", async () => {
		await company.change("offers", ANN, [
			{ entity: "offer", as: "t1", set: { title: "Website", default_tax_rate: 20 } },
			{ entity: "block", as: "tb1", set: { offer_id: "t1", title: "Design", amount: 1, cost_per_item: 100 } },
			{ entity: "block", as: "tb2", set: { offer_id: "t1", title: "Buch", amount: 1, cost_per_item: 100 } },
		]);
		const change = (entity: string, id: string, set: Record<string, number | boolean>) =>
			company.change("offers", ANN, [{ entity, id, set }]);
		const now = async () => {
			const { row, children } = (await company.record("offers", "offer", "t1"))!;
			const rates = children.find(({ entity }) => entity === "block")!.rows.map(({ tax }) => tax);
			return [row.tax, row.show_tax_per_item, ...rates];
		};
		assert.deepEqual(await now(), [40, false, 20, 20]);
		await change("offer", "t1", { default_tax_rate: 10 });
		assert.deepEqual(await now(), [20, false, 10, 10]);
		const { set } = await change("block", "tb2", { tax: 0 });
		assert.deepEqual(await now(), [10, true, 10, 0]);
		await company.undo("offers", ANN, set);
		assert.deepEqual(await now(), [20, false, 10, 10]);
		await change("block", "tb2", { tax: 0 });
		await change("offer", "t1", { default_tax_rate: 20 });
		assert.deepEqual(await now(), [10, true, 10, 0]);
		await change("offer", "t1", { show_tax_per_item: false });
		assert.deepEqual(await now(), [40, false, 20, 20]);
	});

	it("issues an invoice from an offer, keeps it as it was, and cancels it with one of its own", async () => {
		await company.change("organization", ANN, [
			{ entity: "profile", id: "only", set: { name: "engrd OG", address_city: "Wien", vat_id: "ATU1" } },
		]);
		const client = await make({ legal_name: "Müller & Co", address_city: "Graz", billing_email: "buch@m.example" });
		await company.change("offers", ANN, [
			{ entity: "offer", as: "o1", set: { title: "Website", client_id: client, show_tax_per_item: true } },
			{ entity: "block", set: { offer_id: "o1", title: "Design", amount: 1.5, cost_per_item: 99.99, tax: 20 } },
			{ entity: "block", set: { offer_id: "o1", title: "Buch", amount: 1, cost_per_item: 10, tax: 10 } },
		]);
		const act = (action: string, id?: string, input?: Record<string, string>) =>
			company.act("invoices", ANN, { action, id, input });
		const invoice = async (id: string) => (await company.record("invoices", "invoice", id))!;
		await assert.rejects(act("from_offer", undefined, { offer: "o1" }), /still a draft/);
		await company.change("offers", ANN, [{ entity: "offer", id: "o1", set: { status: "accepted" } }]);
		const { id } = await act("from_offer", undefined, { offer: "o1" });
		const draft = (await invoice(id)).row;
		assert.deepEqual([draft.number, draft.recipient_email, draft.gross], [null, "buch@m.example", 190.99]);

		await act("issue", id);
		const { row, locked } = await invoice(id);
		assert.match(String(row.number), /^re-\d{4}-1000$/);
		assert.match(locked!, /can't be changed/);
		const change = (set: Record<string, string>) => company.change("invoices", ANN, [{ entity: "invoice", id, set }]);
		await assert.rejects(change({ title: "x" }), /can't be changed/);
		await assert.rejects(company.change("invoices", ANN, [{ entity: "invoice", id, remove: true }]), /can't be/);
		await assert.rejects(act("issue", id), /issued already/);

		await company.change("organization", ANN, [{ entity: "profile", id: "only", set: { name: "Other" } }]);
		const sheet = await company.document("invoices", "invoice", id);
		assert.match(sheet!.html, /engrd OG/);
		assert.match(sheet!.html, /Müller &amp; Co/);
		assert.doesNotMatch(sheet!.html, /Other|ENTWURF/);

		const { set } = await act("mark_paid", id);
		assert.equal((await invoice(id)).row.status, "paid");
		await company.undo("invoices", ANN, set);
		assert.equal((await invoice(id)).row.status, "issued");

		const back = (await invoice((await act("cancel", id)).id)).row;
		assert.match(String(back.number), /-1001$/);
		assert.deepEqual([back.gross, back.corrects_id, back.status], [-190.99, id, "issued"]);
		assert.equal((await invoice(id)).row.status, "cancelled");
		await assert.rejects(act("cancel", id), /cancelled already/);
		await assert.rejects(act("cancel", String(back.id)), /can't be cancelled/);
	});

	it("takes the recipient of another client, and issues nothing incomplete", async () => {
		const [one, two] = [await make({ legal_name: "One" }), await make({ legal_name: "Two" })];
		const { ids } = await company.change("invoices", ANN, [{ entity: "invoice", set: { client_id: one } }]);
		await company.change("invoices", ANN, [{ entity: "invoice", id: ids[0]!, set: { client_id: two } }]);
		assert.equal((await company.record("invoices", "invoice", ids[0]!))!.row.recipient_name, "Two");
		await assert.rejects(
			company.act("invoices", ANN, { action: "issue", id: ids[0]! }),
			/name and address .*, a position/,
		);
	});
});

describe("an app without the others", () => {
	it("writes an offer and an invoice with the sender from its own settings and a recipient typed in", async () => {
		const own = {
			sender_name: "Ada OG",
			sender_address: "Gasse 1\n1010 Wien",
			default_tax_rate: 10,
			currency: "CHF",
		};
		const alone = new Office([offersApp, invoicesApp]);
		for (const app of ["offers", "invoices"])
			await alone.change(app, ANN, [{ entity: "settings", id: "only", set: own }]);
		await alone.change("offers", ANN, [
			{ entity: "offer", as: "o", set: { title: "Website", recipient_name: "Müller", status: "ready" } },
			{ entity: "block", set: { offer_id: "o", title: "Design", amount: 1, cost_per_item: 100 } },
		]);
		const offer = (await alone.record("offers", "offer", "o"))!.row;
		assert.deepEqual([offer.gross, offer.currency], [110, "CHF"]);
		const { id } = await alone.act("invoices", ANN, { action: "from_offer", input: { offer: "o" } });
		alone.remove("offers");
		await alone.change("invoices", ANN, [{ entity: "invoice", id, set: { recipient_name: "Müller" } }]);
		await alone.act("invoices", ANN, { action: "issue", id });
		const { row } = (await alone.record("invoices", "invoice", id))!;
		assert.deepEqual([row.status, row.offer_id_title, row.recipient_name], ["issued", "Website", "Müller"]);
		await alone.change("invoices", ANN, [{ entity: "settings", id: "only", set: { sender_name: "Other" } }]);
		assert.match((await alone.document("invoices", "invoice", id))!.html, /Ada OG/);
		await assert.rejects(
			alone.change("invoices", ANN, [{ entity: "invoice", set: { client_id: "c" } }]),
			/"contacts" is not in this place/,
		);
	});

	it("keeps an offer that is ready as it was, whatever Company and Contacts say later", async () => {
		await company.change("organization", ANN, [{ entity: "profile", id: "only", set: { name: "engrd OG" } }]);
		const client = await make({ legal_name: "Müller", contact_name: "Eva", vat_id: "ATU1" });
		await company.change("offers", ANN, [
			{
				entity: "offer",
				as: "o",
				set: { title: "Site", client_id: client, introduction: "{{recipient_vat_id}}", status: "ready" },
			},
		]);
		await company.change("organization", ANN, [{ entity: "profile", id: "only", set: { name: "Other" } }]);
		await company.change("contacts", ANN, [{ entity: "contact", id: client, remove: true }]);
		const { html } = (await company.document("offers", "offer", "o"))!;
		assert.match(html, /engrd OG/);
		assert.match(html, /Eva/);
		assert.match(html, /ATU1/);
		assert.equal((await company.record("offers", "offer", "o"))!.row.client_id_title, "Müller");
	});

	it("logs time and gives tasks to whoever signs in", async () => {
		const alone = new Office([timeApp, tasksApp]);
		await alone.change("tasks", ANN, [{ entity: "task", as: "t", set: { title: "Call", assignee_id: "ann" } }]);
		assert.equal((await alone.record("tasks", "task", "t"))!.row.assignee_id_title, "Ann");
		const { ids } = await alone.change("time", ANN, [{ entity: "entry", set: { task_id: "t", hours: 1 } }]);
		alone.remove("tasks");
		await alone.change("time", ANN, [{ entity: "entry", id: ids[0]!, set: { hours: 2 } }]);
		const { row } = (await alone.record("time", "entry", ids[0]!))!;
		assert.deepEqual([row.person_id_title, row.work, row.task_id_title, row.hours], ["Ann", "Call", "Call", 2]);
		await assert.rejects(
			alone.change("time", ANN, [{ entity: "entry", set: { hours: 1, person_id: "bo" } }]),
			/place/,
		);
	});

	it("shows nothing of an app the caller may not read, and keeps the name it knew", async () => {
		const shelves = new Map(APPS.map(({ name }) => [name, new Shelf()] as const));
		const open = new Office(APPS, new Set(), shelves);
		const [id] = (await open.change("contacts", ANN, [{ entity: "contact", set: { legal_name: "Müller" } }])).ids;
		await open.change("offers", ANN, [{ entity: "offer", set: { title: "Site", client_id: id! } }]);
		const closed = new Office(APPS, new Set(["contacts"]), shelves);
		const found = await closed.find("offers", { entity: "contacts.contact" });
		assert.deepEqual([found.total, /not in this place/.test(found.missing!)], [0, true]);
		assert.equal(await closed.record("offers", "contacts.contact", id!), null);
		assert.equal((await closed.find("offers", { entity: "offer" })).rows[0]!.client_id_title, "Müller");
	});
});

describe("a printed text", () => {
	it("keeps plain tags only, closed, and shows the rest as text", () => {
		assert.equal(printable('<p onclick="x">a <b>b</p><script>x</script>'), "<p>a <b>b</b></p>");
		assert.equal(printable('<img src=x onerror=y><a href="file:///etc">l</a> 1 < 2'), "l 1 &lt; 2");
		assert.equal(printable("<scr<script>ipt>x"), "&lt;scr");
		assert.equal(printable("a\nb & c"), "a<br>b &amp; c");
	});
});

describe("tasks", () => {
	it("numbers a task, follows its assignee and closes it", async () => {
		const [id] = (await company.change("tasks", ANN, [{ entity: "task", set: { title: "Call the printer" } }])).ids;
		const task = async () => (await company.record("tasks", "task", id!))!;
		assert.partialDeepStrictEqual((await task()).row, { identifier: "T-1", status: "todo", assignee_kind: "none" });
		const eva = await make({ first_name: "Eva", type: "person" });
		await company.change("tasks", ANN, [{ entity: "task", id: id!, set: { assignee_id: eva } }]);
		assert.equal((await task()).row.assignee_kind, "person");
		await company.change("tasks", ANN, [
			{ entity: "task", id: id!, set: { assignee_kind: "agent", status: "done" } },
		]);
		const { row, history } = await task();
		assert.equal(row.assignee_id, null);
		assert.ok(row.completed_at);
		assert.partialDeepStrictEqual(history[0]!.changes[0], { before: { status: "todo" }, after: { status: "done" } });
		await assert.rejects(
			company.change("tasks", ANN, [{ entity: "task", id: id!, set: { status: "finished" } }]),
			/is one of: todo, in_progress, request, done, cancelled/,
		);
	});

	it("signs a comment with whoever wrote it", async () => {
		const agent: Who = { kind: "agent", id: "a1", name: "Agent" };
		const { ids } = await company.change("tasks", ANN, [{ entity: "task", as: "t", set: { title: "Draft" } }]);
		await company.change("tasks", agent, [{ entity: "comment", set: { task_id: ids[0]!, content: "Done." } }]);
		const page = (await company.record("tasks", "task", ids[0]!))!;
		const [comment] = page.children.find(({ entity }) => entity === "comment")!.rows;
		assert.partialDeepStrictEqual(comment, { author: "Agent", author_kind: "agent" });
		assert.ok(comment!.created_at);
	});

	it("keeps a project's lead and dates in step with its team and phases", async () => {
		const [ada, bo] = [
			await make({ first_name: "Ada", type: "person" }),
			await make({ first_name: "Bo", type: "person" }),
		];
		const { ids } = await company.change("projects", ANN, [
			{ entity: "project", as: "p", set: { title: "Site" } },
			{ entity: "phase", set: { project_id: "p", title: "Two", start_date: "2027-02-01", end_date: "2027-03-01" } },
			{ entity: "phase", set: { project_id: "p", title: "One", start_date: "2027-01-04" } },
			{ entity: "member", set: { project_id: "p", contact_id: ada, role: "lead" } },
		]);
		const { row } = (await company.record("projects", "project", ids[0]!))!;
		assert.deepEqual([row.start_date, row.end_date, row.lead_id_title], ["2027-01-04", "2027-03-01", "Ada"]);
		await assert.rejects(
			company.change("projects", ANN, [{ entity: "phase", id: ids[2]!, set: { end_date: "2026-12-01" } }]),
			/ends before it starts/,
		);
		await company.change("projects", ANN, [{ entity: "member", set: { project_id: ids[0]!, contact_id: bo } }]);
		await assert.rejects(
			company.change("projects", ANN, [{ entity: "member", set: { project_id: ids[0]!, contact_id: bo } }]),
			/twice/,
		);
	});

	it("keeps the tasks of a deleted phase, and only the picture a cover shows", async () => {
		const { ids } = await company.change("projects", ANN, [
			{ entity: "project", as: "p", set: { title: "Site" } },
			{ entity: "phase", as: "f", set: { project_id: "p", title: "One" } },
			{ entity: "cover_image", as: "a", set: { project_id: "p", name: "a", data: "data:a" } },
			{ entity: "project", id: "p", set: { cover: '{"type":"image","value":"a"}' } },
		]);
		const [project, phase] = ids as [string, string];
		const task = (await company.change("tasks", ANN, [{ entity: "task", set: { title: "Do", phase_id: phase } }]))
			.ids[0]!;
		assert.equal((await company.record("tasks", "task", task))!.row.project_id, project);
		await company.change("projects", ANN, [{ entity: "phase", id: phase, remove: true }]);
		const { row } = (await company.record("tasks", "task", task))!;
		assert.deepEqual([row.project_id, row.phase_id], [project, null]);
		assert.equal((await company.find("projects", { entity: "cover_image" })).total, 1);
		await company.change("projects", ANN, [{ entity: "project", id: project, set: { cover: null } }]);
		assert.equal((await company.find("projects", { entity: "cover_image" })).total, 0);
	});
});

describe("time", () => {
	const log = async (set: Record<string, string | number | boolean>) =>
		(await company.change("time", ANN, [{ entity: "entry", set: { date: "2026-12-01", hours: 1, ...set } }])).ids[0]!;
	const entry = async (id: string) => (await company.record("time", "entry", id))!.row;
	const bill = (input: Record<string, string>) =>
		company.act("invoices", ANN, { action: "from_time", input: { from: "2026-12-01", to: "2026-12-31", ...input } });

	/** A client with two projects, a phase and a task in the first, and a rate for design. */
	async function client() {
		const id = await make({ legal_name: "Müller GmbH" });
		const { ids } = await company.change("projects", ANN, [
			{ entity: "project", as: "p", set: { title: "Site", client_id: id } },
			{ entity: "phase", as: "f", set: { project_id: "p", title: "Concept" } },
			{ entity: "project", set: { title: "Shop", client_id: id } },
		]);
		const [site, phase, shop] = ids as [string, string, string];
		const task = (await company.change("tasks", ANN, [{ entity: "task", set: { title: "Sketch", phase_id: phase } }]))
			.ids[0]!;
		await company.change("organization", ANN, [
			{ entity: "discipline", set: { name: "Design", short: "DES", rate: 110 } },
		]);
		return { id, site, phase, shop, task };
	}

	it("fills in whose time it is and what the task belongs to", async () => {
		const { site, phase, task } = await client();
		const id = await log({ task_id: task, hours: 1.5 });
		assert.partialDeepStrictEqual(await entry(id), {
			person_id_title: "Ann",
			project_id: site,
			phase_id: phase,
			work: "Sketch",
			hours: 1.5,
			billable: true,
		});
		await assert.rejects(log({ hours: 0 }), /more than 0/);
		await assert.rejects(log({ start_time: "9:30" }), /like 09:30/);
		const agent: Who = { kind: "agent", id: "a1", name: "Agent" };
		await assert.rejects(
			company.change("time", agent, [{ entity: "entry", set: { hours: 1 } }]),
			/needs "person_id"/,
		);
	});

	it("bills open time once, and frees it with the draft or the cancelled invoice", async () => {
		const { id, site, shop, task } = await client();
		const first = await log({ task_id: task, hours: 1.5, discipline: "Design" });
		await log({ project_id: site, hours: 0.25, discipline: "Design", date: "2026-12-03" });
		await log({ project_id: shop, hours: 2 });
		await log({ project_id: shop, hours: 5, billable: false });
		await log({ project_id: shop, hours: 5, date: "2027-01-01" });

		const made = await bill({ client: id });
		assert.match(made.note!, /1 of its positions have no price/);
		const { row, children } = (await company.record("invoices", "invoice", made.id))!;
		assert.partialDeepStrictEqual(row, { client_id: id, net: 192.5, service_period: "01.12.2026 – 03.12.2026" });
		const blocks = children.find(({ entity }) => entity === "block")!.rows;
		assert.deepEqual(
			blocks.map(({ title, amount, cost_per_item }) => [title, amount, cost_per_item]),
			[
				["Shop", null, null],
				["Stunden", 2, 0],
				["Site", null, null],
				["Design", 1.75, 110],
			],
		);
		await assert.rejects(bill({ client: id }), /no open billable time/);
		await company.change("organization", ANN, [
			{ entity: "profile", id: "only", set: { name: "engrd OG", address_street: "Gasse 1" } },
		]);
		await assert.rejects(company.act("invoices", ANN, { action: "issue", id: made.id }), /"Stunden" have no price/);
		const change = (set: Record<string, string | number>) =>
			company.change("time", ANN, [{ entity: "entry", id: first, set }]);
		await change({ notes: "Two sketches" });
		await assert.rejects(change({ hours: 3 }), /on an invoice/);
		await assert.rejects(
			company.change("time", ANN, [{ entity: "entry", id: first, remove: true }]),
			/on an invoice/,
		);

		await company.change("invoices", ANN, [{ entity: "invoice", id: made.id, remove: true }]);
		await change({ hours: 3 });
		const again = await bill({ project: site });
		assert.equal((await company.record("invoices", "invoice", again.id))!.row.net, 357.5);

		await company.change("organization", ANN, [
			{ entity: "profile", id: "only", set: { name: "engrd OG", address_street: "Gasse 1" } },
		]);
		await company.act("invoices", ANN, { action: "issue", id: again.id });
		await assert.rejects(bill({ project: site }), /no open billable time/);
		await company.act("invoices", ANN, { action: "cancel", id: again.id });
		assert.ok((await bill({ project: site })).id);
	});

	it("doesn't bill time twice when a deleted draft comes back", async () => {
		const { site } = await client();
		await log({ project_id: site });
		const draft = await bill({ project: site });
		const { set } = await company.change("invoices", ANN, [{ entity: "invoice", id: draft.id, remove: true }]);
		await bill({ project: site });
		await assert.rejects(company.undo("invoices", ANN, set), /another invoice already/);
	});
});

describe("the company's own tables", () => {
	const table = async (input: Record<string, string>) =>
		(await company.look("organization", "table", input)) as {
			total: number;
			rows: { id: string; cells: Record<string, unknown> }[];
		};

	it("keeps typed cells, changes one of a row, and finds rows by them", async () => {
		const { id } = await company.act("organization", ANN, {
			action: "make_table",
			input: {
				title: "Lager",
				columns: JSON.stringify([
					{ name: "Teil", type: "text" },
					{ name: "Menge", type: "number", unit: "Stk" },
					{ name: "Geliefert", type: "date" },
					{ name: "Zustand", type: "choice", options: ["neu", "gebraucht"] },
				]),
				rows: JSON.stringify([
					{ Teil: "Schraube", Menge: "1.200,5", Geliefert: "3.2.2027", Zustand: "Neu" },
					{ Teil: "Kurbel", Menge: 4 },
				]),
			},
		});
		const { rows } = await table({ table: id });
		assert.deepEqual(rows[0]!.cells, { Teil: "Schraube", Menge: 1200.5, Geliefert: "2027-02-03", Zustand: "neu" });
		const put = (input: object) =>
			company.act("organization", ANN, { action: "put_rows", id, input: { rows: JSON.stringify([input]) } });
		const { set } = await put({ id: rows[1]!.id, Zustand: "gebraucht" });
		assert.equal((await table({ table: id, where: '{"Menge":{"max":10}}' })).rows[0]!.cells.Zustand, "gebraucht");
		assert.equal((await table({ table: id, sort: "-Menge" })).rows[0]!.cells.Teil, "Schraube");
		assert.equal((await table({ table: id, search: "kurb" })).total, 1);
		await company.undo("organization", ANN, set);
		assert.equal((await table({ table: id, search: "kurb" })).rows[0]!.cells.Zustand, null);
		await assert.rejects(put({ Zustand: "kaputt" }), /one of: neu, gebraucht/);
		await assert.rejects(put({ Farbe: "rot" }), /no column "Farbe"/);
	});

	it("keeps a file beside the records and gives it only through a record that names it", async () => {
		const bytes = new TextEncoder().encode("%PDF");
		const { id: file } = await company.of("organization").keep({ name: "logo.pdf", mime: "application/pdf", bytes });
		const { ids } = await company.change("organization", ANN, [{ entity: "asset", set: { title: "Logo", file } }]);
		const row = (await company.record("organization", "asset", ids[0]!))!.row;
		assert.equal(row.file_title, "logo.pdf (application/pdf, 1 KB)");
		assert.deepEqual((await company.of("organization").file(company.call(), "asset", ids[0]!, "file"))!.bytes, bytes);
		await assert.rejects(
			company.change("organization", ANN, [{ entity: "asset", set: { title: "Logo", file: "nothing" } }]),
			/not kept/,
		);
	});
});

describe("knowledge", () => {
	const add = async (set: Record<string, string>) =>
		(await company.change("knowledge", ANN, [{ entity: "page", set }])).ids[0]!;
	const search = async (question: string, where?: object) =>
		(await company.look("knowledge", "search", {
			question,
			...(where === undefined ? {} : { where: JSON.stringify(where) }),
		})) as { title: string; path: string; heading: string | null; text: string }[];

	it("finds the passage that answers, inside longer words too, and names where it stands", async () => {
		const folder = await add({ title: "Handbuch" });
		await add({
			title: "Montage",
			parent_id: folder,
			text: "# Werkzeug\n\nEin Inbusschlüssel.\n\n# Garantie\n\nDie Gewährleistungsfrist beträgt drei Jahre.",
		});
		await add({ title: "Urlaub", text: "Drei Wochen im Sommer." });
		const [best] = await search("Wie lange ist die Gewährleistung?");
		assert.equal(best!.heading, "Garantie");
		assert.equal(best!.path, "Handbuch");
		assert.match(best!.text, /drei Jahre/);
		assert.deepEqual(await search("Quantenphysik"), []);
	});

	it("filters by categories, and keeps a page out of itself", async () => {
		await company.change("knowledge", ANN, [
			{ entity: "category", set: { name: "Kunde" } },
			{ entity: "category", set: { name: "Datum", type: "date" } },
		]);
		const [a, b] = [
			await add({ title: "Bericht A", text: "Baustelle" }),
			await add({ title: "Bericht B", text: "Baustelle" }),
		];
		const mark = (id: string, category: string, values: string) =>
			company.act("knowledge", ANN, { action: "mark", id, input: { category, values } });
		await mark(a, "Kunde", "Müller\nHuber");
		await mark(a, "Datum", "1.3.2027");
		await mark(b, "Kunde", "Huber");
		const titles = async (where: object) => (await search("Baustelle", where)).map(({ title }) => title).sort();
		assert.deepEqual(await titles({ Kunde: "Huber" }), ["Bericht A", "Bericht B"]);
		assert.deepEqual(await titles({ Kunde: "Huber", Datum: { min: "2027-01-01" } }), ["Bericht A"]);
		await company.change("knowledge", ANN, [{ entity: "page", id: b, set: { parent_id: a } }]);
		await assert.rejects(
			company.change("knowledge", ANN, [{ entity: "page", id: a, set: { parent_id: b } }]),
			/inside itself/,
		);
		const { set } = await company.act("knowledge", ANN, { action: "remove_page", id: a });
		assert.deepEqual(await search("Baustelle"), []);
		await company.undo("knowledge", ANN, set);
		assert.equal((await search("Baustelle")).length, 2);
	});
});

describe("the text of a file", () => {
	it("reads a PDF with its headings and says where a page begins", async () => {
		const bytes = await readFile(new URL("./contract.pdf", import.meta.url));
		const text = (await textOf("contract.pdf", bytes)) ?? "";
		assert.match(text, /^# Wartungsvertrag/);
		assert.match(text, /## Reaktionszeit\n\n.*36 Stunden/);
		assert.match(text, /\*Seite 2\*\n\n## Kündigung/);
		assert.equal(await textOf("scan.png", bytes), undefined);
		assert.equal(await textOf("broken.pdf", new Uint8Array([1, 2, 3])), undefined);
	});

	it("types the columns of a CSV by what is in them", () => {
		const { columns, rows } = tableOf('PLZ;Ort;Menge;Ab\n01067;"Dresden; Mitte";1.200,5;3.2.2027\n8010;Graz;4;\n');
		assert.deepEqual(
			columns.map(({ type }) => type),
			["text", "text", "number", "date"],
		);
		assert.equal(rows[0]!.Ort, "Dresden; Mitte");
	});
});
