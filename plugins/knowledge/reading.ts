// Reads what fills Knowledge from outside: files people brought, and sources. Only looks; the actions write.

import { createHash } from "node:crypto";
import { type FetchAt, type Fetches, Refused, type StoredRow } from "../../kit/define.ts";
import { fetchPublic } from "../../kit/net.ts";
import type { Call, Records } from "../../kit/records.ts";
import { tableOrText } from "../../kit/tables-in.ts";
import { readPages } from "../../logic/site/pages.ts";
import { parsed } from "../../logic/table-records.ts";
import { type Incoming, keepsOriginal, OF_FOLDER, PAGE, type ReadFile, TEXT_MAX, thingsOf } from "./items.ts";
import { isDue, leavesOut, type Read, SOURCE } from "./sources.ts";

/** At most so many files of a folder are read, each up to so many bytes. */
const FILES_MAX = 1_000;
const SIZE_MAX = 10_000_000;

const TYPES: Readonly<Record<string, string>> = {
	pdf: "application/pdf",
	docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
	vcf: "text/vcard",
	png: "image/png",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	gif: "image/gif",
	webp: "image/webp",
	svg: "image/svg+xml",
};
const typeOf = (name: string) =>
	TYPES[/\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? ""] ?? "application/octet-stream";

/** Sources being read now. */
const reading = new Set<string>();

export const fetches: Fetches = {
	add_files: async ({ files }, at): Promise<ReadFile[]> => {
		const read: ReadFile[] = [];
		for (const one of parsed(files, "files") as { readonly path?: unknown; readonly file?: unknown }[]) {
			const kept = await at.file(String(one.file));
			if (kept === undefined) throw new Refused(`"${one.path}" was not kept.`);
			const path = String(one.path || kept.name).replace(/^\/+/, "");
			read.push({
				path,
				state: "",
				text: (await tableOrText(path, kept.bytes))?.slice(0, TEXT_MAX),
				...(keepsOriginal(path) ? { original: kept.id } : {}),
			});
		}
		return read;
	},
	add_source: async ({ address, machine }, at) =>
		machine ? { path: (await at.folders.reached(String(machine), String(address))).path } : {},
	refresh_source: async (_input, at): Promise<Read | undefined> => {
		const source = await at.records.get(SOURCE, at.id ?? "");
		if (source === undefined) return undefined;
		if (reading.has(source.id)) throw new Refused(`"${source.title}" is being read.`);
		reading.add(source.id);
		try {
			return source.kind === "folder" ? await readFolder(source, at) : await readWebsite(source, at);
		} catch (error) {
			return { failed: error instanceof Error ? error.message : String(error) };
		} finally {
			reading.delete(source.id);
		}
	},
};

async function readFolder(source: StoredRow, at: FetchAt): Promise<Read> {
	const folder = await at.folders.chosen(String(source.machine), String(source.address));
	const out = leavesOut(source);
	const states = new Map(
		(await at.records.all(PAGE, { source_id: source.id })).map((page) => [String(page.address), page.state]),
	);
	const { files, more } = await folder.files(FILES_MAX);
	const read: ReadFile[] = [];
	const unread: string[] = [];
	let large = 0;
	for (const file of files) {
		const { path, state, size } = file;
		if (out(path)) continue;
		if (size > SIZE_MAX) {
			large++;
			continue;
		}
		// A folder's own text is kept with the folder.
		const keptAt = path.includes("/") && OF_FOLDER.test(path) ? path.replace(/[^/]*$/, "") : path;
		if (states.get(keptAt) === state) {
			read.push({ path, state, same: true });
			continue;
		}
		try {
			const bytes = await folder.read(file);
			const name = path.split("/").at(-1)!;
			const original = keepsOriginal(path) ? await at.keep({ name, mime: typeOf(name), bytes }) : undefined;
			read.push({ path, state, text: (await tableOrText(name, bytes))?.slice(0, TEXT_MAX), original });
		} catch (error) {
			if (!(error instanceof Refused)) throw error;
			unread.push(path);
		}
	}
	return { things: thingsOf(read), unread, more: more + large };
}

async function readWebsite(source: StoredRow, at: FetchAt): Promise<Read> {
	const known = (await at.records.all(PAGE, { source_id: source.id })).map(({ address }) => String(address));
	const { pages, unread, more } = await readPages(fetchPublic, String(source.address), {
		known,
		skip: leavesOut(source),
	});
	// A page stands in the one its address goes on from.
	const pathOf = (url: string) => new URL(url).pathname.replace(/(\/index)?\.\w+$|\/+$/, "");
	const urls = new Map(pages.map(({ url }) => [pathOf(url), url]));
	const aboveOf = (url: string): string | null => {
		let path = pathOf(url);
		while (path.includes("/")) {
			path = path.slice(0, path.lastIndexOf("/"));
			const above = path === "" ? undefined : urls.get(path);
			if (above !== undefined) return above;
		}
		return null;
	};
	const things = pages.map(
		({ url, title, text }): Incoming => ({
			address: url,
			parent: aboveOf(url),
			title,
			text,
			state: createHash("sha256").update(`${title}\n${text}`).digest("hex").slice(0, 20),
		}),
	);
	const depth = ({ address }: Incoming) => pathOf(address).split("/").length;
	return { things: things.sort((a, b) => depth(a) - depth(b)), unread, more };
}

/** Reads every source whose time has come. */
export async function refreshDue(records: Records, call: Call, now = Date.now()): Promise<void> {
	const { rows } = await records.find(call, { entity: "source", limit: 200 });
	for (const source of rows as unknown as StoredRow[]) {
		if (!isDue(source, now) || reading.has(source.id)) continue;
		await records.act(call, { action: "refresh_source", id: source.id });
	}
}
