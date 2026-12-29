// Setting an organization up: reading its website and documents, importing contacts, and the page that takes it all over.

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { DESKTOP, openPage, owner } from "@earendil-works/pi-roam/v1/testing";
import writeExcel from "write-excel-file/node";
import { fetchPublic, isPublic } from "../kit/net.ts";
import { Records } from "../kit/records.ts";
import { tableOrText } from "../kit/tables-in.ts";
import { columnsOf, namedIn } from "../logic/contact-table.ts";
import { parseCsv } from "../logic/csv.ts";
import { readSite } from "../logic/site/read.ts";
import { contactsApp } from "../plugins/contacts/app.ts";
import { organizationApp } from "../plugins/organization/app.ts";
import { setupApp } from "../plugins/setup/app.ts";
import { hands, saying } from "./hands.ts";
import { installed } from "./installed.ts";
import { ANN, Office, Shelf } from "./office.ts";
import { website } from "./website.ts";
import { openWorld } from "./world.ts";

let site: Awaited<ReturnType<typeof website>>;
before(async () => {
	site = await website();
});
after(() => site.close());

/** Runs `fn` while websites on this machine may be read. */
async function anywhere<T>(fn: () => Promise<T>): Promise<T> {
	process.env.WIZARDS_FETCH_ANYWHERE = "1";
	try {
		return await fn();
	} finally {
		delete process.env.WIZARDS_FETCH_ANYWHERE;
	}
}

describe("fetching", () => {
	it("knows the public web from this machine and its networks", () => {
		for (const closed of [
			"127.0.0.1",
			"10.1.2.3",
			"172.20.0.1",
			"192.168.1.1",
			"169.254.169.254",
			"100.100.0.1",
			"0.0.0.0",
			"::1",
			"fe80::1",
			"fd00::1",
			"::ffff:127.0.0.1",
			"64:ff9b::7f00:1",
			"2002:7f00:1::",
		])
			assert.equal(isPublic(closed), false, closed);
		for (const open of ["1.1.1.1", "172.32.0.1", "2606:4700::1111"]) assert.equal(isPublic(open), true, open);
	});

	it("reaches nothing on this machine, by number or by name", async () => {
		await assert.rejects(fetchPublic(site.address), /not on the public web/);
		await assert.rejects(fetchPublic(site.address.replace("127.0.0.1", "localhost")), /not on the public web/);
		await assert.rejects(fetchPublic("http://[::ffff:127.0.0.1]/"), /not on the public web/);
		await assert.rejects(fetchPublic("file:///etc/passwd"), /Only http/);
	});
});

describe("reading", () => {
	it("a website: who the organization is, how it looks, and its pages", async () => {
		const { profile, links, colors, pages } = await anywhere(() => readSite(site.address, fetchPublic));
		assert.partialDeepStrictEqual(profile, {
			name: "Möbel Muster GmbH",
			brand_name: "Möbel Muster",
			address_street: "Holzweg 7",
			address_zip: "8010",
			address_city: "Graz",
			address_country: "AT",
			vat_id: "ATU12345678",
			managing_director: "Ada Muster",
		});
		assert.match(profile.logo_url!, /^data:image\/svg/);
		assert.equal(links[0]?.label, "Instagram");
		assert.deepEqual(colors.map(({ value }) => value).slice(0, 2), ["#0b6e4f", "#e07a1f"]);
		assert.deepEqual(
			pages.map(({ topic }) => topic),
			["home", "imprint", "about", "services", "questions"],
		);
		assert.match(pages[3]!.text, /^# Leistungen\n\n## Maßtische\n\nAus Eiche & Nuss[\s\S]*- Aufmaß vor Ort\n/);
		assert.doesNotMatch(pages[3]!.text, /track|Datenschutz/);
	});

	it("tables: CSV as Excel writes it, Excel files and address book cards", async () => {
		const csv = Buffer.from("Firma;Ort\r\nM\xfcller;Graz", "latin1");
		assert.equal(await tableOrText("kunden.csv", csv), "Firma;Ort\nMüller;Graz");
		const excel = await writeExcel([
			[{ value: "Firma" }, { value: "Seit" }],
			[{ value: "Müller" }, { value: new Date("2026-01-31"), type: Date, format: "dd.mm.yyyy" }],
		]).toBuffer();
		assert.equal(await tableOrText("kunden.xlsx", excel), "Firma;Seit\nMüller;2026-01-31");
		const card =
			"BEGIN:VCARD\r\nVERSION:3.0\r\nN:Groß;Eva;;Dr.;\r\nORG:Müller GmbH;Einkauf\r\nEMAIL;TYPE=work:eva@\r\n mueller.example\r\nEND:VCARD";
		const [head = [], line = []] = parseCsv((await tableOrText("eva.vcf", Buffer.from(card)))!);
		const columns = columnsOf(head);
		const cells = head.flatMap((name, at) => (line[at] ? [[columns[name], line[at]]] : []));
		assert.deepEqual(namedIn(Object.fromEntries(cells)), {
			organisation: { legal_name: "Müller GmbH" },
			person: { name_prefix: "Dr.", first_name: "Eva", last_name: "Groß", email: "eva@mueller.example" },
		});
	});
});

describe("importing contacts", () => {
	const TABLE = `Kundennummer;Firma;Vorname;Nachname;E-Mail;PLZ;Ort;UID-Nummer;Funktion;Umsatz
K-7;Müller GmbH;Eva;Groß;eva@mueller.example;8010;Graz;ATU1;Einkauf;1200
;Müller GmbH;Max;Klein;max@mueller.example;8010;Graz;;;
;;Lena;Hofer;lena@hofer.example;1070;Wien;;;`;
	const rowsOf = async (office: Office, entity: string) => (await office.find("contacts", { entity })).rows;

	it("makes each once, with who works where, and fills in only what is missing", async () => {
		const office = new Office([contactsApp]);
		const [there] = (
			await office.change("contacts", ANN, [{ entity: "contact", set: { legal_name: "Müller GmbH", phone: "1" } }])
		).ids;
		const { set, note } = await office.act("contacts", ANN, { action: "import_table", input: { table: TABLE } });
		assert.match(note!, /Made 3, filled in 1, .*Not used: Umsatz/);
		const contacts = await rowsOf(office, "contact");
		assert.equal(contacts.length, 4);
		assert.partialDeepStrictEqual(
			contacts.find(({ id }) => id === there),
			{ phone: "1", address_city: "Graz", vat_id: "ATU1" },
		);
		assert.equal(new Set(contacts.map((row) => row.reference_id)).size, 4);
		const relations = await rowsOf(office, "relation");
		assert.deepEqual(
			relations.map(({ to_contact_id }) => to_contact_id),
			[there, there],
		);
		assert.ok(relations.some(({ position }) => position === "Einkauf"));

		await office.act("contacts", ANN, { action: "import_table", input: { table: TABLE } });
		assert.equal((await rowsOf(office, "contact")).length, 4);
		assert.equal((await rowsOf(office, "relation")).length, 2);
		assert.ok(set);
	});

	it("takes the columns it is told", async () => {
		const office = new Office([contactsApp]);
		const input = {
			table: "Kd;AP\nMüller;Eva Groß",
			columns: '{"Kd":"company","AP":"full_name"}',
			roles: "client",
		};
		await office.act("contacts", ANN, { action: "import_table", input });
		const contacts = await rowsOf(office, "contact");
		assert.deepEqual(contacts.map((row) => row.display_name).sort(), ["Eva Groß", "Müller"]);
		await assert.rejects(
			office.act("contacts", ANN, { action: "import_table", input: { ...input, columns: '{"Kd":"firm"}' } }),
			/There is no "firm"/,
		);
	});
});

it("reads a website again without losing what was taken, and leaves what a person wrote unticked", async () => {
	const near = new Office([organizationApp]);
	await near.change("organization", ANN, [
		{ entity: "profile", id: "only", set: { name: "Möbel Muster e.U.", vat_id: "ATU12345678" } },
	]);
	const setup = new Records(setupApp, new Shelf(), {
		changed: () => {},
		fetches: {
			read_site: async ({ address }) => ({ site: await anywhere(() => readSite(String(address), fetchPublic)) }),
		},
	});
	const call = near.call();
	const read = () => setup.act(call, { action: "read_site", input: { address: site.address } });
	const all = async (entity: string) => (await setup.find(call, { entity, limit: 200 })).rows;
	await read();
	const findings = await all("finding");
	const of = (field: string) => findings.find((row) => row.field === field);
	assert.equal(of("vat_id"), undefined);
	assert.equal(of("name")?.chosen, false);
	assert.equal(of("phone")?.chosen, true);
	const [home] = await all("source");
	await setup.change(call, [{ entity: "source", id: String(home!.id), set: { taken: true } }]);
	await read();
	assert.equal((await all("source")).length, 5);
	assert.equal((await all("finding")).length, findings.length);
});

it("sets an organization up on its page: reads, takes over, and says where it is", async () => {
	await anywhere(async () => {
		const world = await openWorld(DESKTOP);
		try {
			const { press, type, shows, once, js } = hands(() => world.page);
			const [list] = await world.change("setup", [
				{
					entity: "source",
					set: { title: "Kunden.xlsx", text: "Firma;Ort\nAlpenblick Hotels AG;Innsbruck" },
				},
			]);
			assert.ok(list);
			await world.page.open(world.path("setup"));
			await press("the website", 'document.querySelector("#setup-website")');
			await type(site.address);
			await press("Read", saying("button", "Read"));
			await shows("Pages and documents");
			await once("the name", '[...document.querySelectorAll("input")].some((e) => e.value === "Möbel Muster GmbH")');
			// One finding is left out.
			await press("the phone", `document.querySelector('[role=checkbox][aria-label="Take over Phone"]')`);
			await once(
				"unticked",
				`document.querySelector('[role=checkbox][aria-label="Take over Phone"]').ariaChecked === "false"`,
			);
			await press(
				"Take over",
				'[...document.querySelectorAll("button")].find((e) => /^Take over \\d+ entries$/.test(e.textContent.trim()))',
			);
			await shows("This is where it is now");
			// A Pi refuses the styles a library puts into the page itself.
			await once(
				"the notice in its place",
				'getComputedStyle(document.querySelector("[data-sonner-toaster]") ?? document.body).position === "fixed"',
			);
			await once("all decided", `!document.body.innerText.includes("What the website says about you")`);
			await once("only the imprint left", `document.querySelectorAll('[data-record^="source "]').length === 1`);

			await world.page.open(world.path("organization"));
			await press("Info", `document.querySelector('[data-part="info"]')`);
			await once(
				"the organization",
				'[...document.querySelectorAll("input")].some((e) => e.value === "ATU12345678")',
			);
			assert.equal(
				await js('[...document.querySelectorAll("input")].some((e) => e.value === "+43 316 123456")'),
				false,
			);
			await world.page.open(world.path("contacts"));
			await shows("Alpenblick Hotels AG");
			await world.page.open(world.path("knowledge"));
			await shows("127.0.0.1");
		} finally {
			await world.close();
		}
	});
});

it("starts from the empty brand page of Organization", async () => {
	await anywhere(async () => {
		const world = await openWorld(DESKTOP);
		try {
			const { press, type, shows } = hands(() => world.page);
			await world.page.open(world.path("organization"));
			await press("Brand", saying("a", "Brand"));
			await shows("Set up your brand");
			await press("the website", 'document.querySelector("#setup-website")');
			await type(site.address);
			await press("Read", saying("button", "Read"));
			await shows("What the website says about you");
			await world.page.open(world.path("organization"));
			await shows("wait for your check");
		} finally {
			await world.close();
		}
	});
});

it("leads a new organization to its setup, until someone leaves that for later", async () => {
	process.env.WIZARDS_COMPANY = "Möbel Muster";
	const page = await openPage(
		{
			plugins: [installed()],
			viewport: DESKTOP,
			colorScheme: "light",
			allowWarnings: "the pages' packages warn on their own",
			as: owner,
		},
		context,
	);
	try {
		const { press, once, shows, js } = hands(() => page);
		await page.open("/?app=wizards.setup.organization");
		await shows("Set up the organization");
		await press("Later", saying("button", "Later"));
		await once("the button gone", `!${saying("button", "Later")}`);
		await page.open("/?app=wizards.setup.organization");
		await once("the place", 'location.pathname.startsWith("/w/")');
		await shows("Global");
		assert.equal(await js(`document.body.innerText.includes("Set up the organization")`), false);
	} finally {
		delete process.env.WIZARDS_COMPANY;
		await page.close(context);
	}
});

it("goes on setting up after Pi loaded its page anew", async () => {
	const page = await openPage(
		{ plugins: [installed()], viewport: DESKTOP, allowWarnings: "the pages' packages warn on their own", as: owner },
		context,
	);
	try {
		const { once, js } = hands(() => page);
		await page.open("/");
		// What the start page keeps when it is cut off after the apps were installed.
		const going = { name: "Atelier Nord", apps: ["contacts", "offers", "setup"], wizards: false, themes: false };
		await js(
			`sessionStorage.setItem("wizards.setup.going", ${JSON.stringify(JSON.stringify({ going, until: Date.now() + 60_000 }))})`,
		);
		await page.open("/?app=wizards.setup.organization");
		await once("the place", 'location.pathname.startsWith("/w/")');
		await once("its name", 'document.body.innerText.includes("Atelier Nord")');
		assert.equal(await js('sessionStorage.getItem("wizards.setup.going")'), null, "and not a second time");
	} finally {
		await page.close(context);
	}
});

it("leads to a model provider where no agent can answer yet, and to the first client from the first offer", async () => {
	const world = await openWorld(DESKTOP, "light", "owner", undefined, false);
	try {
		const { press, type, shows, once, js } = hands(() => world.page);
		await world.change("setup", [{ entity: "source", set: { title: "Notiz", text: "Hallo" } }]);
		await world.page.open(world.path("setup"));
		await shows("There is none here yet");
		await press("Add a model provider", saying("button", "Add a model provider"));
		await shows("OpenRouter");
		assert.equal(await js(`document.body.innerText.includes("without an answer")`), false);

		await world.page.open(world.path("offers"));
		await press("Create offer", saying("button", "Create offer"));
		await press("the client", 'document.querySelector("#create-offer-client")');
		await shows("No contacts yet");
		await type("Harbour Bakery");
		await press("as an organization", saying("[cmdk-item]", "Add “Harbour Bakery” as an organization"));
		await once(
			"the client chosen",
			`document.querySelector("#create-offer-client")?.textContent.trim() === "Harbour Bakery"`,
		);
		await press("the title", 'document.querySelector("#create-offer-title")');
		await type("New menu cards");
		await press("Create offer", saying("[role=dialog] button", "Create offer"));
		await shows("Mark as ready");
	} finally {
		await world.close();
	}
});
