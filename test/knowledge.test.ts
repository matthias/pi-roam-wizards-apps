// What fills Knowledge: files and folders people bring, tables, websites and folders that keep themselves up to date.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import type { Folders, PlainRow } from "../kit/define.ts";
import { fetchPublic } from "../kit/net.ts";
import { readPages } from "../logic/site/pages.ts";
import { knowledgeApp } from "../plugins/knowledge/app.ts";
import { fetches, refreshDue } from "../plugins/knowledge/reading.ts";
import { ANN, Office } from "./office.ts";
import { website } from "./website.ts";

type Item = { id: string; title: string; parent: string | null; kind: string; source: string | null };

/** A folder on a machine: its files by their paths, changed in the tests. */
function disk(files: Map<string, string | Uint8Array>): Folders {
	const open = async (_machine: string, path: string) => ({
		path,
		files: async (most: number) => ({
			files: [...files]
				.slice(0, most)
				.map(([path, held]) => ({ path, size: held.length, state: `${held.length} ${String(held).slice(0, 80)}` })),
			more: Math.max(0, files.size - most),
		}),
		read: async ({ path }: { readonly path: string }) => {
			const held = files.get(path)!;
			return typeof held === "string" ? new TextEncoder().encode(held) : held;
		},
	});
	return { reached: open, chosen: open };
}

function room(files = new Map<string, string | Uint8Array>()) {
	const office = new Office([knowledgeApp], new Set(), new Map(), { fetches }, disk(files));
	const act = (action: string, id?: string, input?: Record<string, string | boolean | null>) =>
		office.act("knowledge", ANN, { action, id, input });
	const items = async () => (await office.look("knowledge", "contents", {})) as unknown as Item[];
	/** The tree as lines: `Handbuch/Montage`. */
	const tree = async () => {
		const all = await items();
		const pathOf = (item: Item): string => {
			const above = all.find(({ id }) => id === item.parent);
			return above === undefined ? item.title : `${pathOf(above)}/${item.title}`;
		};
		return all.map(pathOf).sort();
	};
	const named = async (title: string) => (await items()).find((item) => item.title === title)!;
	const row = async (entity: string, id: string) => (await office.record("knowledge", entity, id))!.row as PlainRow;
	const keep = async (name: string, bytes: Uint8Array | string) =>
		(
			await office.of("knowledge").keep({
				name,
				mime: "application/octet-stream",
				bytes: typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes,
			})
		).id;
	return { office, act, items, tree, named, row, keep };
}

describe("files brought to Knowledge", () => {
	it("become folders, pages, tables and files, all in one change", async () => {
		const { office, act, tree, named, row, keep } = room();
		const pdf = await readFile(new URL("./contract.pdf", import.meta.url));
		const given = {
			"Handbuch/README.md": "Alles für neue Leute.",
			"Handbuch/Montage/eiche.md": "# Tische aus Eiche\n\nZuerst die Beine.",
			"Handbuch/Preise.csv": "Größe;Preis\nS;120\nM;1.250,50\n",
			"Handbuch/Vertrag.pdf": pdf,
			"foto.png": new Uint8Array([1, 2, 3]),
		};
		const files = await Promise.all(
			Object.entries(given).map(async ([path, bytes]) => ({
				path,
				file: await keep(path.split("/").at(-1)!, bytes),
			})),
		);
		const { set } = await act("add_files", undefined, { files: JSON.stringify(files) });
		assert.deepEqual(await tree(), [
			"Handbuch",
			"Handbuch/Montage",
			"Handbuch/Montage/Tische aus Eiche",
			"Handbuch/Preise",
			"Handbuch/Vertrag",
			"foto",
		]);
		assert.equal((await row("page", (await named("Handbuch")).id)).text, "Alles für neue Leute.");
		const prices = await named("Preise");
		assert.equal(prices.kind, "table");
		const table = (await office.look("knowledge", "table", {
			table: prices.id,
			where: '{"Preis":{"min":1000}}',
		})) as {
			rows: { cells: object }[];
		};
		assert.deepEqual(table.rows[0]!.cells, { Größe: "M", Preis: 1250.5 });
		const contract = await row("page", (await named("Vertrag")).id);
		assert.match(String(contract.text), /36 Stunden/);
		assert.match(String(contract.original_title), /^Vertrag\.pdf/);
		const [passage] = (await office.look("knowledge", "search", { question: "Preis der Größe M" })) as {
			title: string;
			text: string;
		}[];
		assert.equal(passage!.title, "Preise");
		await office.undo("knowledge", ANN, set);
		assert.deepEqual(await tree(), []);
	});

	it("a second folder of the same name joins the first", async () => {
		const { act, tree, keep } = room();
		for (const name of ["a.md", "b.md"])
			await act("add_files", undefined, {
				files: JSON.stringify([{ path: `Notizen/${name}`, file: await keep(name, name) }]),
			});
		assert.deepEqual(await tree(), ["Notizen", "Notizen/a", "Notizen/b"]);
	});
});

describe("a table in Knowledge", () => {
	it("takes rows, moves like a page, and is no text", async () => {
		const { office, act, named, row } = room();
		const { id } = await act("make_table", undefined, {
			title: "Preise",
			columns: '[{"name":"Größe"},{"name":"Preis","type":"number","unit":"€"}]',
			rows: '[{"Größe":"S","Preis":120}]',
		});
		await act("put_rows", id, { rows: '[{"Größe":"M","Preis":"250"}]' });
		await assert.rejects(act("put_rows", id, { rows: '[{"Preis":"viel"}]' }), /takes a number/);
		const [folder] = (await office.change("knowledge", ANN, [{ entity: "page", set: { title: "Verkauf" } }])).ids;
		await office.change("knowledge", ANN, [{ entity: "page", id, set: { parent_id: folder! } }]);
		assert.equal((await named("Preise")).parent, folder);
		assert.equal((await office.find("knowledge", { entity: "row" })).total, 2);
		await act("remove_page", folder);
		assert.equal((await office.find("knowledge", { entity: "row" })).total, 0);
		await assert.rejects(row("page", id));
	});
});

describe("a folder as a source", () => {
	const files = () =>
		new Map<string, string | Uint8Array>([
			["Montage/README.md", "Wie montiert wird."],
			["Montage/Eiche.md", "Zuerst die Beine."],
			["Montage/Nuss.md", "Zuerst die Platte."],
			["Preise.csv", "Größe;Preis\nS;120\n"],
		]);
	const added = async (held: Map<string, string | Uint8Array>) => {
		const at = room(held);
		const { id } = await at.act("add_source", undefined, { address: "/firma/Handbuch", machine: "m1" });
		await at.act("refresh_source", id);
		return { ...at, id };
	};

	it("fills a folder, writes only what changed, and leaves no history when nothing did", async () => {
		const held = files();
		const { office, act, tree, named, row, id } = await added(held);
		assert.deepEqual(await tree(), [
			"Handbuch",
			"Handbuch/Montage",
			"Handbuch/Montage/Eiche",
			"Handbuch/Montage/Nuss",
			"Handbuch/Preise",
		]);
		assert.partialDeepStrictEqual(await row("source", id), { count: 3, more: 0, problem: null, every: "hour" });
		const eiche = await named("Eiche");
		const before = await office.of("knowledge").recent(50);
		await act("refresh_source", id);
		assert.equal((await office.of("knowledge").recent(50)).length, before.length);

		held.set("Montage/Eiche.md", "Zuerst die Beine, dann die Platte.");
		held.set("Preise.csv", "Größe;Preis\nS;130\nM;150\n");
		held.set("Neu/Lager.md", "Regal 7.");
		held.delete("Montage/Nuss.md");
		await act("refresh_source", id);
		assert.equal((await named("Eiche")).id, eiche.id);
		assert.match(String((await row("page", eiche.id)).text), /dann die Platte/);
		assert.deepEqual(await tree(), [
			"Handbuch",
			"Handbuch/Montage",
			"Handbuch/Montage/Eiche",
			"Handbuch/Neu",
			"Handbuch/Neu/Lager",
			"Handbuch/Preise",
		]);
		assert.equal((await office.find("knowledge", { entity: "row" })).total, 2);
		const [last] = await office.of("knowledge").recent(1);
		assert.equal(
			last!.changes.some(({ title }) => title === "Montage"),
			false,
		);
	});

	it("is changed there, not here, until someone takes a page over or deletes it", async () => {
		const held = files();
		const { office, act, tree, named, row, id } = await added(held);
		const eiche = await named("Eiche");
		const write = () =>
			office.change("knowledge", ANN, [{ entity: "page", id: eiche.id, set: { text: "Mein Text." } }]);
		await assert.rejects(write(), /comes from a source/);
		await office.change("knowledge", ANN, [{ entity: "category", set: { name: "Holz" } }]);
		await act("mark", eiche.id, { category: "Holz", values: "Eiche" });
		await act("take_over", eiche.id);
		await write();
		await act("remove_page", (await named("Nuss")).id);
		held.set("Montage/Eiche.md", "Neu dort.");
		held.set("Montage/Nuss.md", "Neu dort.");
		await act("refresh_source", id);
		assert.equal((await row("page", eiche.id)).text, "Mein Text.");
		assert.deepEqual(await tree(), ["Handbuch", "Handbuch/Montage", "Handbuch/Montage/Eiche", "Handbuch/Preise"]);

		// What the source wrote goes with it; the page taken over stays.
		const { set } = await act("remove_source", id);
		assert.deepEqual(await tree(), ["Handbuch", "Handbuch/Eiche"]);
		await office.undo("knowledge", ANN, set);
		await act("remove_source", id, { keep: true });
		assert.equal((await named("Preise")).source, null);
	});

	it("keeps everything when it can't be read, and says why", async () => {
		const held = files();
		const at = await added(held);
		const count = (await at.items()).length;
		const office = at.office;
		const broken = {
			...office.call(),
			folders: {
				reached: () => Promise.reject(new Error("no")),
				chosen: () => Promise.reject(new Error("The machine can't be reached.")),
			},
		};
		await office.of("knowledge").act(broken, { action: "refresh_source", id: at.id });
		assert.equal((await at.items()).length, count);
		assert.match(String((await at.row("source", at.id)).problem), /can't be reached/);
	});

	it("is read again once its time has come", async () => {
		const held = files();
		const { office, act, named, id } = await added(held);
		held.set("Montage/Buche.md", "Neu.");
		const records = office.of("knowledge");
		await refreshDue(records, office.call());
		assert.equal(await named("Buche"), undefined);
		await refreshDue(records, office.call(), Date.now() + 3_700_000);
		assert.ok(await named("Buche"));
		await office.change("knowledge", ANN, [{ entity: "source", id, set: { every: "never" } }]);
		held.delete("Montage/Buche.md");
		await refreshDue(records, office.call(), Date.now() + 9_000_000_000);
		assert.ok(await named("Buche"));
		await assert.rejects(
			act("add_source", undefined, { address: "/firma/Handbuch", machine: "m1" }),
			/is a source already/,
		);
	});
});

describe("a website as a source", () => {
	let site: Awaited<ReturnType<typeof website>>;
	before(async () => {
		site = await website();
		process.env.WIZARDS_FETCH_ANYWHERE = "1";
	});
	after(() => {
		delete process.env.WIZARDS_FETCH_ANYWHERE;
		site.close();
	});

	it("follows the links below its address, and stops at the most", async () => {
		const all = await readPages(fetchPublic, site.address);
		assert.equal(all.name, "Möbel Muster");
		assert.deepEqual(all.pages.map(({ title }) => title).sort(), [
			"Häufige Fragen",
			"Impressum",
			"Leistungen",
			"Tische, die bleiben",
			"Über uns",
		]);
		const few = await readPages(fetchPublic, site.address, { most: 2 });
		assert.equal(few.pages.length, 2);
		assert.ok(few.more > 0);
		assert.equal((await readPages(fetchPublic, `${site.address}/leistungen`)).pages.length, 1);
	});

	it("fills its folder with the site's pages", async () => {
		const { act, tree, row, named } = room();
		const { id } = await act("add_source", undefined, { address: site.address, title: "Website" });
		await act("refresh_source", id);
		assert.deepEqual(await tree(), [
			"Website",
			"Website/Häufige Fragen",
			"Website/Impressum",
			"Website/Leistungen",
			"Website/Tische, die bleiben",
			"Website/Über uns",
		]);
		assert.match(String((await row("page", (await named("Leistungen")).id)).text), /Aus Eiche & Nuss/);
		const gone = await act("add_source", undefined, { address: `${site.address}/nichts` });
		await act("refresh_source", gone.id);
		assert.match(String((await row("source", gone.id)).problem), /404/);
		await assert.rejects(act("add_source", undefined, { address: "kein ort" }), /no address/);
	});
});
