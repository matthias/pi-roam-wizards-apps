// Contacts beside its fields: several e-mails and phones, the history others write, and two contacts becoming one.

import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import type { Plain, Who } from "../kit/define.ts";
import { reachKey } from "../logic/contact-reach.ts";
import { contactsApp } from "../plugins/contacts/app.ts";
import { invoicesApp } from "../plugins/invoices/app.ts";
import { offersApp } from "../plugins/offers/app.ts";
import { organizationApp } from "../plugins/organization/app.ts";
import { projectsApp } from "../plugins/projects/app.ts";
import { ANN, Office } from "./office.ts";

const AGENT: Who = { kind: "agent", id: "s1", name: "Agent" };
let company: Office;
beforeEach(() => {
	company = new Office([organizationApp, contactsApp, offersApp, invoicesApp, projectsApp]);
});

const make = async (set: Record<string, string>, entity = "contact", app = "contacts") =>
	(await company.change(app, ANN, [{ entity, set }])).ids[0]!;
const row = async (id: string) => (await company.record("contacts", "contact", id))?.row;
/** Its other e-mails and phones; two made at once have no order. */
const also = async (id: string) =>
	String((await row(id))!.also_at)
		.split(", ")
		.sort();
const channel = (contact_id: string, kind: string, value: string, label = "") =>
	make({ contact_id, kind, value, label }, "channel");
const log = (entries: object[] | object, who = ANN) =>
	company.act("contacts", who, { action: "log", input: { entries: JSON.stringify(entries) } });
type Shown = { id: string; title: string; open: boolean; at: string; about: { id: string; name: string }[] };
const history = async (id: string, before?: string) =>
	(await company.look("contacts", "history", { id, ...(before === undefined ? {} : { before }) })) as unknown as {
		entries: Shown[];
		more: string | null;
	};
const titles = async (id: string) => (await history(id)).entries.map(({ title }) => title);
const merge = (id: string, other: string) => company.act("contacts", ANN, { action: "merge", id, input: { other } });

describe("several e-mails and phones", () => {
	it("are found by the search, and go with the contact", async () => {
		const eva = await make({ type: "person", first_name: "Eva", last_name: "Groß", email: "eva@firm.example" });
		await channel(eva, "email", "eva@home.example", "private");
		await channel(eva, "phone", "+43 664 1234567", "mobile");
		assert.deepEqual(await also(eva), ["+43 664 1234567", "eva@home.example"]);
		assert.equal((await company.find("contacts", { entity: "contact", search: "home.example" })).total, 1);
		const { set } = await company.change("contacts", ANN, [{ entity: "contact", id: eva, remove: true }]);
		assert.equal((await company.find("contacts", { entity: "channel" })).total, 0);
		await company.undo("contacts", ANN, set);
		assert.equal((await company.find("contacts", { entity: "channel" })).total, 2);
		assert.deepEqual(await also(eva), ["+43 664 1234567", "eva@home.example"]);
	});

	it("are the same however they are written", () => {
		for (const one of ["+43 664 1234567", "0043 (0)664/123 45 67", "0664 1234567", "tel:+436641234567"])
			assert.equal(reachKey(one), "6641234567", one);
		assert.equal(reachKey("+43 1 5123456"), reachKey("01/512 34 56"));
		assert.notEqual(reachKey("+43 664 1234567"), reachKey("+43 664 1234568"));
		assert.equal(reachKey("Eva Groß <Eva@Firm.example>"), reachKey("mailto:eva@firm.example"));
		assert.equal(reachKey("12"), "");
	});

	it("come in with a table: the first of each is the main one", async () => {
		const table =
			"Vorname,Nachname,E-Mail,E-Mail 2,Telefon,Mobil\nEva,Groß,a@x.example,b@x.example,01 5123456,0664 1234567\nIda,Berg,i@x.example,,,0699 1234567";
		await company.act("contacts", ANN, { action: "import_table", input: { table } });
		const [eva, ida] = (await company.find("contacts", { entity: "contact" })).rows;
		assert.equal(eva!.phone, "01 5123456");
		assert.deepEqual(await also(String(eva!.id)), ["0664 1234567", "b@x.example"]);
		assert.deepEqual([ida!.phone, ida!.also_at], ["0699 1234567", null]);
		const again = await company.act("contacts", ANN, { action: "import_table", input: { table } });
		assert.match(again.note!, /^Made 0, filled in 0, 2 were there/);
	});
});

describe("the history", () => {
	it("finds whose addresses these are, and makes no contact for the others", async () => {
		const firm = await make({ legal_name: "Müller GmbH", email: "office@mueller.example" });
		const eva = await make({ type: "person", first_name: "Eva", last_name: "Groß", phone: "0664 1234567" });
		await channel(eva, "email", "eva@home.example");
		await make({ type: "person", first_name: "Me", last_name: "Myself", email: "me@engrd.example", roles: "team" });
		const { note } = await log([
			{
				addresses: ["Eva <EVA@home.example>", "me@engrd.example", "office@mueller.example"],
				kind: "email",
				direction: "in",
				title: "Your offer",
				link: "https://mail.example/1",
				at: "2026-12-01T09:00:00+01:00",
			},
			{ addresses: ["nobody@else.example"], title: "Spam" },
			{ addresses: ["+43 664 1234567"], kind: "call", title: "Call" },
		]);
		assert.match(note!, /^Wrote 2, left out 1\. No contact has: me@engrd\.example, nobody@else\.example/);
		assert.equal((await company.find("contacts", { entity: "contact" })).total, 3);
		assert.deepEqual(await titles(firm), ["Your offer"]);
		const { entries } = await history(eva);
		assert.deepEqual(
			entries.map(({ title }) => title),
			["Call", "Your offer"],
		);
		assert.equal(entries[1]!.at, "2026-12-01T08:00:00.000Z");
		assert.deepEqual(entries[1]!.about.map(({ name }) => name).sort(), ["Eva Groß", "Müller GmbH"]);
		const reached = await company.look("contacts", "reached", { addresses: '["eva@home.example","x@y.example"]' });
		assert.deepEqual(reached, { "eva@home.example": [eva], "x@y.example": [] });
	});

	it("keeps an entry of a source once, and what an agent waits for until it closes it", async () => {
		const [one, two] = [await make({ legal_name: "One" }), await make({ legal_name: "Two" })];
		const mail = { contacts: [one], kind: "email", title: "Hello", source: "mail", source_id: "m1" };
		await log({ ...mail, at: "2026-12-01T08:00:00Z" });
		await log({ ...mail, title: "Hello again", contacts: [two] });
		assert.deepEqual(await titles(one), []);
		const [entry] = (await history(two)).entries;
		assert.deepEqual([entry!.title, entry!.at], ["Hello again", "2026-12-01T08:00:00.000Z"]);

		await log({ contacts: [one], title: "Waits for a reply", source_id: "t1", open: true }, AGENT);
		await log({ contacts: [one], title: "Other session", source_id: "t1" }, { ...AGENT, id: "s2" });
		await log({ contacts: [one], title: "Has replied", source_id: "t1" }, AGENT);
		const all = (await history(one)).entries;
		assert.deepEqual(all.map(({ title, open }) => `${title} ${open}`).sort(), [
			"Has replied false",
			"Other session false",
		]);
	});

	it("deletes an entry for good: its source doesn't bring it back", async () => {
		const one = await make({ legal_name: "One" });
		const mail = { contacts: [one], title: "Secret", source: "mail", source_id: "m1" };
		await log(mail);
		const [entry] = (await history(one)).entries;
		await company.act("contacts", ANN, { action: "forget", input: { entry: entry!.id } });
		assert.match((await log(mail)).note!, /Wrote 0, left out 1/);
		assert.deepEqual(await titles(one), []);
	});

	it("shows an organization that of its people, page by page", async () => {
		const firm = await make({ legal_name: "Firm" });
		const eva = await make({ type: "person", first_name: "Eva", last_name: "Groß" });
		await make({ from_contact_id: eva, to_contact_id: firm }, "relation");
		const at = (nr: number) => new Date(Date.UTC(2026, 0, 1, 0, Math.floor(nr / 2))).toISOString();
		await log(
			Array.from({ length: 50 }, (_, nr) => ({
				contacts: nr % 5 === 0 ? [eva, firm] : [nr % 3 === 0 ? firm : eva],
				title: `No. ${nr}`,
				at: at(nr),
			})),
		);
		const seen: string[] = [];
		let before: string | undefined;
		for (let page = 0; page < 5; page++) {
			const { entries, more } = await history(firm, before);
			seen.push(...entries.map(({ title }) => title));
			if (more === null) break;
			before = more;
		}
		assert.equal(seen.length, 50);
		assert.equal(new Set(seen).size, 50);
		assert.deepEqual([...seen.slice(0, 2)].sort(), ["No. 48", "No. 49"]);
	});

	it("refuses what is no entry, and writes nothing of it then", async () => {
		const one = await make({ legal_name: "One" });
		const good = { contacts: [one], title: "Fine" };
		for (const [wrong, why] of [
			[{ contacts: [one] }, /needs a "title"/],
			[{ contacts: ["ghost"], title: "x" }, /no contact with the id "ghost"/],
			[{ title: "x" }, /names its "contacts"/],
			[{ ...good, link: "javascript:alert(1)" }, /starts with https/],
			[{ ...good, at: "yesterday" }, /a time like/],
			[{ ...good, source_id: "1" }, /needs its "source"/],
			[{ ...good, colour: "red" }, /has no "colour"/],
			[{ ...good, summary: "x".repeat(2001) }, /at most 2000/],
		] as const)
			await assert.rejects(log([good, wrong]), why);
		assert.deepEqual(await titles(one), []);
	});
});

describe("two contacts that are the same", () => {
	it("become one: what it lacks, its people, its e-mails, its history", async () => {
		const kept = await make({ legal_name: "Müller GmbH", email: "a@m.example", roles: "client", notes: "First" });
		const gone = await make({
			legal_name: "Mueller GmbH",
			email: "b@m.example",
			phone: "01 5123456",
			address_city: "Graz",
			roles: "supplier,client",
			notes: "Second",
		});
		const eva = await make({ type: "person", first_name: "Eva", last_name: "Groß" });
		await make({ from_contact_id: eva, to_contact_id: gone }, "relation");
		await make({ from_contact_id: eva, to_contact_id: kept }, "relation");
		await channel(gone, "email", "A@m.example");
		await channel(gone, "email", "c@m.example");
		await log({ contacts: [gone], title: "Before" });
		const before = await row(kept);

		const { set } = await merge(kept, gone);
		const now = (await row(kept))!;
		assert.deepEqual(
			[now.legal_name, now.phone, now.address_city, now.roles, now.notes],
			["Müller GmbH", "01 5123456", "Graz", "client,supplier", "First\n\nSecond"],
		);
		assert.deepEqual(await also(kept), ["b@m.example", "c@m.example"]);
		assert.equal((await company.find("contacts", { entity: "contact" })).total, 2);
		assert.equal((await company.find("contacts", { entity: "relation" })).total, 1);
		assert.equal((await row(gone))!.id, kept);
		await log({ contacts: [gone], title: "After" });
		assert.deepEqual((await titles(kept)).sort(), ["After", "Before"]);

		await company.undo("contacts", ANN, set);
		const back = await row(kept);
		assert.deepEqual({ ...back, updated_at: "" }, { ...before, updated_at: "" });
		assert.equal((await row(gone))!.legal_name, "Mueller GmbH");
		assert.equal((await company.find("contacts", { entity: "relation" })).total, 2);
		assert.deepEqual(await titles(gone), ["Before"]);
	});

	it("are one for the other apps too, also in what can't be changed any more", async () => {
		const [kept, gone, last] = [
			await make({ legal_name: "Kept", address_city: "Wien" }),
			await make({ legal_name: "Gone" }),
			await make({ legal_name: "Last" }),
		];
		const offer = await make({ title: "Website", client_id: gone }, "offer", "offers");
		await merge(kept, gone);
		const page = async () => (await company.record("offers", "offer", offer))!.row;
		assert.deepEqual([(await page()).client_id, (await page()).client_id_title], [kept, "Kept"]);
		const of = async (client: string, is: "equal" | "not" = "equal") =>
			(await company.find("offers", { entity: "offer", filter: [{ field: "client_id", is, value: client }] })).total;
		assert.deepEqual([await of(kept), await of(gone), await of(last), await of(kept, "not")], [1, 1, 0, 0]);
		// Written from what the page showed.
		const was: Record<string, Plain> = { client_id: kept };
		await company.change("offers", ANN, [{ entity: "offer", id: offer, set: { title: "Site" }, was }]);
		// And once more.
		await merge(last, kept);
		assert.deepEqual([(await page()).client_id_title, await of(last)], ["Last", 1]);
		const { set } = await company.change("contacts", ANN, [{ entity: "contact", id: last, remove: true }]);
		assert.equal((await page()).client_id_title, "Kept");
		await company.undo("contacts", ANN, set);
		assert.equal((await page()).client_id_title, "Last");
	});

	it("are refused where they can't be the same, and suggested where they may be", async () => {
		const firm = await make({ legal_name: "Müller GmbH", email: "office@m.example" });
		const eva = await make({ type: "person", first_name: "Eva", last_name: "Groß", email: "office@m.example" });
		await assert.rejects(merge(firm, eva), /organization and a person/);
		await assert.rejects(merge(firm, firm), /with itself/);
		const twin = await make({ type: "person", first_name: "eva", last_name: "Gross" });
		await channel(twin, "email", "OFFICE@m.example");
		const pairs = (await company.look("contacts", "duplicates", { id: twin })) as unknown as {
			other: { id: string };
			same: string[];
		}[];
		assert.deepEqual(
			pairs.map(({ other, same }) => [other.id, same]),
			[[eva, ["name", "email"]]],
		);
		assert.equal(((await company.look("contacts", "duplicates", {})) as unknown[]).length, 1);
		await make({ legal_name: "Mueller" });
		await make({ legal_name: "Müller, Ges.m.b.H. & Co. KG" });
		assert.equal(((await company.look("contacts", "duplicates", { id: firm })) as unknown[]).length, 1);
	});
});
