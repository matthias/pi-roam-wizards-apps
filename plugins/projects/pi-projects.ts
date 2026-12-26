// Every project of Pi has its record here, by itself: named as in Pi, archived with it. A project that was here before
// Pi's brings its notes along as documents.

import {
	type Ctx,
	type FacetHost,
	type PiRoamPrincipal,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import type { Stored, StoredRow } from "../../kit/define.ts";
import { type Followed, follow } from "../../kit/follow.ts";
import type { AppStore } from "../../kit/store.ts";
import { OverviewView } from "./contract.ts";
import { projectsPlugin } from "./plugin.ts";

const PROJECT = "projects.project";
const NOTE = "projects.note";

const PiProjects = projectsPlugin.selection("pi-projects", { kinds: [Project], depth: "below", sort: [] });

/** What the records lack of `rows`: by the record's id, `undefined` for a new one. */
export function lacking(records: readonly StoredRow[], rows: readonly Pick<Followed, "place" | "name">[]) {
	const byPlace = new Map(records.filter(({ pi_place }) => pi_place).map((row) => [row.pi_place, row]));
	const make = rows.filter(({ place }) => !byPlace.has(place));
	const live = new Map<Stored, string>(rows.map(({ place, name }) => [place, name]));
	const change: { readonly id: string; readonly set: Record<string, Stored> }[] = [];
	for (const [place, { id, title, archived }] of byPlace) {
		const name = live.get(place!);
		const set: Record<string, Stored> = {};
		if (name !== undefined && name !== title) set.title = name;
		if ((archived ?? 0) !== (name === undefined ? 1 : 0)) set.archived = name === undefined ? 1 : 0;
		if (Object.keys(set).length > 0) change.push({ id, set });
	}
	return { make, change };
}

export function followPiProjects(host: FacetHost<PiRoamPrincipal>, store: AppStore): void {
	follow(host, projectsPlugin, "projects", store, PiProjects, async ({ records, call, rows, ctx }) => {
		const now = await records.reading(call);
		const { make, change } = lacking(await now.all(PROJECT), rows);
		// Once, as it is first listed: whoever chooses another view for it keeps that.
		for (const { place } of make) {
			const project = await ctx.get(Workspace, { workspace: place });
			if (project.info.value.opensWith === null)
				await project.setOpensWith!({ opensWith: { kind: "view", view: OverviewView } }, ctx);
		}
		if (make.length + change.length > 0)
			await records.own(call, async (tx) => {
				const wanted = lacking(await tx.all(PROJECT), rows);
				for (const { place, name } of wanted.make)
					await tx.insert(PROJECT, { title: name, pi_place: place, timeplan_enabled: 0 }, place);
				for (const { id, set } of wanted.change) await tx.update(PROJECT, id, set);
			});
		const live = new Set<Stored>(rows.map(({ place }) => place));
		for (const { id, pi_place } of await now.all(PROJECT)) {
			if (!pi_place || !live.has(pi_place)) continue;
			for (const note of await now.all(NOTE, { project_id: id })) {
				if (note.document || !String(note.content ?? "").trim()) continue;
				const document = await documentOf(note, pi_place as WorkspaceId, ctx);
				await records.own(call, async (tx) => {
					if ((await tx.get(NOTE, note.id)) !== undefined) await tx.update(NOTE, note.id, { document });
				});
			}
		}
	});
}

/** The note as a document in the project; the same one if this was cut off before. */
async function documentOf(note: StoredRow, workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<string> {
	const by = { kind: "plugin", plugin: projectsPlugin.name } as const;
	const name =
		String(note.title ?? "")
			.trim()
			.slice(0, 200) || "Notes";
	const key = `note:${note.id}`;
	const made = await makeThing(await ctx.get(Things, {}), DocumentKind, { workspace, name, input: {}, by, key }, ctx);
	const held = await ctx.get(DocumentKind.contract, { workspace, thing: made.thing });
	await held.writeText!({ markdown: String(note.content) }, ctx);
	return made.thing;
}
