// An organization in a real Pi with its page open in a browser: every app in one place, with sample records.

import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	type ThingId,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	type OpenedPage,
	openPage,
	owner,
	type PagePerson,
	Place,
	person,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
	targetPath,
	testModelProvider,
	thingsStore,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import { addDays, format, startOfWeek } from "date-fns";
import type { Plain } from "../kit/define.ts";
import type { AppKind } from "../kit/kind.ts";
import type { Wanted } from "../kit/shapes.ts";
import { parts as contacts } from "../plugins/contacts/contract.ts";
import { parts as invoices } from "../plugins/invoices/contract.ts";
import { parts as knowledge } from "../plugins/knowledge/contract.ts";
import { parts as offers } from "../plugins/offers/contract.ts";
import { parts as organization } from "../plugins/organization/contract.ts";
import { parts as projects } from "../plugins/projects/contract.ts";
import { parts as setup } from "../plugins/setup/contract.ts";
import { parts as tasks } from "../plugins/tasks/contract.ts";
import { parts as time } from "../plugins/time/contract.ts";
import { installed } from "./installed.ts";

const KINDS = {
	organization: organization.kind,
	contacts: contacts.kind,
	offers: offers.kind,
	invoices: invoices.kind,
	projects: projects.kind,
	tasks: tasks.kind,
	time: time.kind,
	knowledge: knowledge.kind,
	setup: setup.kind,
};
export type AppName = keyof typeof KINDS;

export type World = {
	readonly page: OpenedPage;
	readonly workspace: WorkspaceId;
	/** The path of an app's page. */
	path(app: AppName): string;
	/** Changes an app's records as the owner; the ids. */
	change(app: AppName, changes: Wanted[]): Promise<readonly string[]>;
	/** Runs an app's action as the owner. */
	act(app: AppName, action: string, id?: string, input?: Record<string, Plain>): Promise<void>;
	/** Makes a project of Pi in the place, and waits until the projects app lists it; its place. */
	project(name: string): Promise<WorkspaceId>;
	/** The path of a place below the organization. */
	below(place: WorkspaceId): string;
	close(): Promise<void>;
};

export async function openWorld(
	viewport: Viewport,
	colorScheme: "light" | "dark" = "light",
	as: "owner" | "editor" | "viewer" = "owner",
	/** The one app installed, and the only thing in the place. */
	only?: AppName,
	/** Without a model no agent answers; a list is what it answers, one after the other. */
	model: boolean | readonly string[] = true,
	/** With a chat in the place that works with the model. */
	chat = false,
): Promise<World> {
	let boss: PagePerson | undefined;
	let made: { workspace: WorkspaceId; path: readonly WorkspaceId[]; things: Record<AppName, ThingId> } | undefined;
	const page = await openPage(
		{
			plugins: [installed(only), TEST_MODEL_PROVIDER, TEST_PLACES],
			viewport,
			colorScheme,
			allowWarnings: "the pages' packages warn on their own",
			as: async (server, ctx) => {
				boss = await owner(server, ctx);
				const by = { kind: "person", person: boss.person } as const;
				const store = await thingsStore(server.host, ctx);
				const workspace = await store.makeWorkspace(
					{ kind: Place.name, workspace: store.pi, name: "engrd", input: {}, by },
					ctx,
				);
				if (model !== false) {
					const script = model === true ? {} : { script: [...model] };
					const provider = await testModelProvider(server, { workspace: store.pi, by: boss, ...script }, ctx);
					if (chat) {
						const input = { model: { provider, model: ids.model("faux-1"), thinking: "off" } };
						await store.makeWorkspace({ kind: SessionWorkspace.name, workspace, name: "Chat", input, by }, ctx);
					}
				}
				const things: Partial<Record<AppName, ThingId>> = {};
				for (const [name, { name: kind }] of Object.entries(KINDS)) {
					if (only !== undefined && name !== only) continue;
					things[name as AppName] = await store.make({ kind, workspace, name, input: {}, by }, ctx);
				}
				made = { workspace, path: [store.pi, workspace], things: things as Record<AppName, ThingId> };
				return as === "owner" ? boss : person(server, { name: "Vera", in: [workspace], role: as }, ctx);
			},
		},
		context,
	);
	const { workspace, things, path } = made!;
	const client = await page.server.client(boss!, context);
	return {
		page,
		workspace,
		path: (app) => targetPath(path, { kind: "thing", workspace, thing: things[app] }),
		change: async (app, changes) =>
			client.root(async (ctx) => {
				const kind: AppKind = KINDS[app];
				const held = await ctx.get(kind.contract, { workspace, thing: things[app] });
				if (held.change === undefined) throw new Error(`${app} can't be changed`);
				return (await held.change({ changes }, ctx)).ids;
			}, context),
		act: async (app, action, id, input = {}) =>
			client.root(async (ctx) => {
				const held = await ctx.get(KINDS[app].contract, { workspace, thing: things[app] });
				if (held.act === undefined) throw new Error(`${app} can't be changed`);
				await held.act({ action, input, ...(id === undefined ? {} : { id }) }, ctx);
			}, context),
		project: async (name) =>
			client.root(async (ctx) => {
				const soon = withAbortSignal(AbortSignal.timeout(20_000), ctx);
				const here = await ctx.get(Workspace, { workspace });
				await until(here.state, () => here.makeWorkspace !== undefined, soon);
				const folder = realpathSync(mkdtempSync(`${tmpdir()}/project-`));
				const made = await here.makeWorkspace!({ kind: Project.name, name, input: { folder } }, ctx);
				const { list } = await ctx.get(ThingsList, {
					workspace: made.workspace,
					kind: projects.single.name,
					from: "here",
				});
				await until(list, ({ rows }) => rows.length === 1, soon);
				return made.workspace;
			}, context),
		below: (place) => targetPath([...path, place], { kind: "workspace", workspace: place }),
		close: () => page.close(context),
	};
}

/** What a small design office has: itself, three contacts, two offers, an invoice. */
export async function sampleRecords(
	world: World,
): Promise<{ readonly offer: string; readonly invoice: string; readonly task: string; readonly project: string }> {
	await world.change("organization", [
		{
			entity: "profile",
			id: "only",
			set: {
				name: "engrd OG",
				brand_name: "engrd",
				address_street: "Lindengasse 12",
				address_zip: "1070",
				address_city: "Wien",
				address_country: "AT",
			},
		},
	]);
	const [client] = await world.change("contacts", [
		{
			entity: "contact",
			set: {
				type: "organisation",
				legal_name: "Müller Möbel GmbH",
				email: "office@mueller.example",
				address_city: "Graz",
			},
		},
		{
			entity: "contact",
			set: { type: "organisation", legal_name: "Alpenblick Hotels AG", address_city: "Innsbruck" },
		},
		{
			entity: "contact",
			set: { type: "person", first_name: "Anna", last_name: "Berger", email: "anna@berger.example" },
		},
	]);
	const [offer] = await world.change("offers", [
		{
			entity: "offer",
			set: { title: "Neue Website", client_id: client!, introduction: "<p>Vielen Dank für Ihr Interesse.</p>" },
		},
		{ entity: "offer", set: { title: "Wartung 2027" } },
	]);
	const block = (order_index: number, set: Wanted["set"]) => ({
		entity: "block",
		set: { offer_id: offer!, order_index, ...set },
	});
	await world.change("offers", [
		{ ...block(0, { type: "headline", title: "Konzept", is_phase: true }) },
		block(1, {
			type: "line_item",
			title: "Workshop",
			content: "<p>Ein Tag vor Ort.</p>",
			amount: 1,
			unit: "d",
			cost_per_item: 1200,
			tax: 20,
		}),
		block(2, {
			type: "line_item",
			title: "Design",
			amount: 24,
			unit: "h",
			cost_per_item: 110,
			tax: 20,
		}),
		block(3, { type: "text", content: "<p>Hosting ist nicht enthalten.</p>" }),
	]);
	const [invoice] = await world.change("invoices", [
		{
			entity: "invoice",
			as: "i1",
			set: {
				title: "Workshop Dezember",
				client_id: client!,
				introduction: "<p>Für unsere Leistungen verrechnen wir {{totals_total_formatted}}.</p>",
				service_period: "Dezember 2026",
			},
		},
		{
			entity: "block",
			set: {
				invoice_id: "i1",
				title: "Workshop",
				content: "<p>Ein Tag vor Ort.</p>",
				unit: "d",
				cost_per_item: 1200,
			},
		},
		{ entity: "block", set: { invoice_id: "i1", title: "Anfahrt", unit: "fixed", cost_per_item: 80 } },
	]);
	const [lena, jonas] = await world.change("contacts", [
		{ entity: "contact", set: { type: "person", first_name: "Lena", last_name: "Hofer", roles: "team" } },
		{ entity: "contact", set: { type: "person", first_name: "Jonas", last_name: "Berger", roles: "team" } },
	]);
	const project = await world.project("Website Müller");
	const [, phase] = await world.change("projects", [
		{
			entity: "project",
			id: project,
			set: { subtitle: "Neuer Auftritt bis zum Sommer", client_id: client!, timeplan_enabled: true },
		},
		{
			entity: "phase",
			as: "ph1",
			set: { project_id: project, title: "Konzept", start_date: "2027-01-04", end_date: "2027-01-29" },
		},
		{
			entity: "phase",
			set: {
				project_id: project,
				title: "Umsetzung",
				start_date: "2027-02-01",
				end_date: "2027-04-16",
				is_main: true,
			},
		},
		{ entity: "project", set: { title: "Interne Ablage", timeplan_enabled: false } },
	]);
	const task = (set: Readonly<Record<string, Plain>>) => ({ entity: "task", set });
	const [first] = await world.change("tasks", [
		{
			...task({
				title: "Startseite entwerfen",
				status: "in_progress",
				assignee_id: lena!,
				phase_id: phase!,
			}),
			as: "t1",
		},
		task({
			title: "Texte der alten Website sammeln",
			assignee_kind: "agent",
			project_id: project,
		}),
		task({ title: "Hosting vergleichen", status: "todo" }),
		task({ title: "Logo freigeben lassen", status: "done", assignee_id: jonas! }),
		{
			entity: "comment",
			set: { task_id: "t1", content: "Erster Entwurf bis **Freitag**:\n\n- Kopfbereich\n- Referenzen" },
		},
	]);
	const monday = startOfWeek(new Date(), { weekStartsOn: 1 });
	const day = (index: number) => format(addDays(monday, index), "yyyy-MM-dd");
	const entry = (index: number, hours: number, set: Readonly<Record<string, Plain>>) => ({
		entity: "entry",
		set: { date: day(index), hours, ...set },
	});
	await world.change("time", [
		entry(0, 3.5, { task_id: first!, discipline: "Design", start_time: "09:00", notes: "Kopfbereich skizziert" }),
		entry(1, 2, { task_id: first!, discipline: "Design", start_time: "10:00" }),
		entry(1, 1.25, { task_id: first!, discipline: "Design", start_time: "14:00", notes: "Referenzen" }),
		entry(2, 1, { project_id: project, notes: "Abstimmung mit dem Kunden" }),
		entry(2, 0.5, { manual_project_title: "Büro", manual_task_title: "Ablage", billable: false }),
		entry(0, 6, { task_id: first!, person_id: lena! }),
		{ entity: "report", set: { title: "Website Müller", group_by: "project,user" } },
	]);
	return { offer: offer!, invoice: invoice!, task: first!, project };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	// Run on its own: the organization stays open, to look at in any browser.
	const { DESKTOP } = await import("@earendil-works/pi-roam/v1/testing");
	const world = await openWorld(DESKTOP);
	await sampleRecords(world);
	const token = await world.page.browser.evaluate<string>('localStorage.getItem("pi.sign-in")');
	console.log(
		JSON.stringify({
			origin: world.page.origin,
			token,
			paths: Object.keys(KINDS).map((app) => world.path(app as AppName)),
		}),
	);
}
