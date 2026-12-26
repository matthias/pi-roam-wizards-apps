// Projects: work for a client or for the organization itself, with its team, its phases in time, and its notes. Their tasks
// are the tasks app's.

import { type Action, type App, Refused, type Stored, type Tx, words } from "../../kit/define.ts";
import { projectImport } from "../../logic/import-projects.ts";
import { coverOf } from "../../logic/projects.ts";

const text = (en: string, de: string) => ({ type: "text", label: words(en, de) }) as const;
const date = (en: string, de: string) => ({ type: "date", label: words(en, de) }) as const;
const PROJECT = { type: "ref", to: "projects.project", label: words("Project", "Projekt"), required: true } as const;

async function settle(tx: Tx, id: string): Promise<void> {
	const project = (await tx.get("projects.project", id))!;
	const members = await tx.all("projects.member", { project_id: id });
	if (new Set(members.map(({ contact_id }) => contact_id)).size < members.length)
		throw new Refused("Somebody is in the team twice.");
	const next: Record<string, Stored> = {
		lead_id: members.find(({ role }) => role === "lead")?.contact_id ?? null,
	};
	const phases = await tx.all("projects.phase", { project_id: id });
	for (const phase of phases)
		if (phase.start_date && phase.end_date && String(phase.end_date) < String(phase.start_date))
			throw new Refused(`The phase "${phase.title}" ends before it starts.`);
	const dates = phases
		.flatMap(({ start_date, end_date }) => [start_date, end_date])
		.filter(Boolean)
		.map(String)
		.sort();
	// Phases with dates say when the project runs; without them it is what somebody set.
	if (project.timeplan_enabled === 1 && dates.length > 0)
		Object.assign(next, { start_date: dates[0], end_date: dates.at(-1) });
	else if (project.start_date && project.end_date && String(project.end_date) < String(project.start_date))
		throw new Refused("The project ends before it starts.");
	const cover = coverOf(project.cover);
	for (const image of await tx.all("projects.cover_image", { project_id: id }))
		if (cover?.type !== "image" || cover.value !== image.id) await tx.remove("projects.cover_image", image.id);
	const changed = Object.entries(next).filter(([field, value]) => (project[field] ?? null) !== value);
	if (changed.length > 0) await tx.update("projects.project", id, Object.fromEntries(changed));
}

const last = async (tx: Tx, entity: "projects.phase" | "projects.note", project: Stored | undefined) =>
	Math.max(-1, ...(await tx.all(entity, { project_id: project! })).map(({ order_index }) => Number(order_index))) + 1;

/** A project from before, or from a table, goes on as one that was just made in Pi. */
const joinPiProject: Action = {
	label: words("Continue as a project in Pi", "Als Projekt in Pi weiterführen"),
	about: "Makes this project, which has no project in Pi yet, the record of one that was just made there and has nothing of its own. It keeps its id, client, phases, tasks and hours; its notes become documents there.",
	on: "project",
	input: { pi_project: { ...PROJECT, about: "The project listed here for the one made in Pi." } },
	undo: false,
	run: async (tx, { id, input }) => {
		const mine = (await tx.get("projects.project", id))!;
		const other = (await tx.get("projects.project", String(input.pi_project)))!;
		if (mine.pi_place) throw new Refused(`"${mine.title}" is a project in Pi already.`);
		if (!other.pi_place || other.archived) throw new Refused(`"${other.title}" is no project in Pi.`);
		const used =
			(await tx.all("projects.phase", { project_id: other.id })).length > 0 ||
			(await tx.all("projects.note", { project_id: other.id })).length > 0 ||
			(await tx.all("tasks.task", { project_id: other.id })).length > 0 ||
			(await tx.all("time.entry", { project_id: other.id })).length > 0;
		if (used) throw new Refused(`"${other.title}" has work of its own already.`);
		const { pi_place = null, title = null, client_id = null } = other;
		await tx.update("projects.project", other.id, { pi_place: null });
		await tx.remove("projects.project", other.id);
		await tx.update("projects.project", id, { pi_place, title, client_id: mine.client_id ?? client_id });
		return { entity: "projects.project", id };
	},
};

export const projectsApp: App = {
	name: "projects",
	label: words("Projects", "Projekte"),
	intro: words(
		"Projects with their team, phases, schedule and notes.",
		"Projekte mit Team, Phasen, Zeitplan und Notizen.",
	),
	adds: words("New project", "Neues Projekt"),
	about: "Every project of Pi below this place, with its client and phases. A new one is made in Pi (pi__coding__project__make) and is listed here by itself, under its workspace's id; its chats, documents and people are in Pi. What is to be done in it are tasks (tasks.task) with the project's id in project_id and a phase's in phase_id.",
	uses: ["contacts", "tasks", "time", "organization"],
	mention: "project",
	entities: {
		project: {
			label: words("project", "Projekt"),
			plural: words("Projects", "Projekte"),
			about: "Its team are members, its time plan are phases, what is known about it is in its notes.",
			title: "title",
			columns: ["title", "client_id", "start_date", "end_date", "lead_id"],
			sort: { field: "title" },
			prompts: [
				words("What is the state of this project?", "Wie steht es um dieses Projekt?"),
				words("Plan its phases", "Die Phasen planen"),
				words("Which tasks are missing?", "Welche Aufgaben fehlen?"),
			],
			settle,
			liesIn: "pi_place",
			elsewhere: ({ pi_place }) =>
				pi_place
					? { fields: ["title"], says: "Its name is that of its project in Pi: rename it there." }
					: undefined,
			goes: async (_tx, { title, pi_place, archived }) => {
				if (pi_place && !archived)
					throw new Refused(`"${title}" is a project in Pi: archive it there, then it can be deleted here.`);
			},
			fields: {
				title: { ...text("Title", "Titel"), required: true },
				pi_place: {
					...text("Project in Pi", "Projekt in Pi"),
					by: "app",
					internal: true,
					about: "The workspace of its project in Pi, with its chats, documents and people. Empty: it has none yet.",
				},
				archived: {
					type: "bool",
					label: words("Archived", "Archiviert"),
					start: 0,
					by: "app",
					internal: true,
					about: "Its project in Pi is archived, private or gone.",
				},
				subtitle: text("Subtitle", "Untertitel"),
				client_id: { type: "ref", to: "contacts.contact", label: words("Client", "Kunde") },
				start_date: { ...date("Start", "Beginn"), about: "Follows the phases once one of them has a date." },
				end_date: { ...date("End", "Ende"), about: "Follows the phases once one of them has a date." },
				lead_id: {
					type: "ref",
					to: "contacts.contact",
					people: true,
					label: words("Lead", "Leitung"),
					by: "app",
					derived: true,
				},
				timeplan_enabled: {
					type: "bool",
					label: words("Plans time", "Plant Zeit"),
					start: 1,
					internal: true,
					about: "false: a project without phases and dates, for tasks and notes only.",
				},
				cover: {
					...text("Cover", "Titelbild"),
					max: 2_000,
					internal: true,
					about: 'JSON: {"type":"color"|"gradient","value":"<CSS>"}.',
				},
				enabled_tabs: {
					...text("Tabs shown", "Gezeigte Reiter"),
					internal: true,
					about: "Comma-separated, in their order; empty: the usual ones.",
				},
			},
		},
		phase: {
			label: words("phase", "Phase"),
			plural: words("Phases", "Phasen"),
			title: "title",
			columns: ["title", "start_date", "end_date", "is_main"],
			sort: { field: "order_index" },
			parent: { entity: "projects.project", field: "project_id" },
			start: async (tx, { project_id }) => ({ order_index: await last(tx, "projects.phase", project_id) }),
			prompts: [
				words("Split it into tasks", "In Aufgaben teilen"),
				words("Move it by a week", "Um eine Woche verschieben"),
			],
			fields: {
				project_id: PROJECT,
				title: { ...text("Title", "Titel"), required: true },
				start_date: date("Start", "Beginn"),
				end_date: date("End", "Ende"),
				is_main: { type: "bool", label: words("Main phase", "Hauptphase"), start: 0 },
				order_index: { type: "decimal", decimals: 0, label: words("Position", "Position") },
			},
		},
		member: {
			label: words("team member", "Teammitglied"),
			plural: words("Team", "Team"),
			title: "role_name",
			columns: ["contact_id", "role", "role_name"],
			sort: { field: "created_at" },
			parent: { entity: "projects.project", field: "project_id" },
			fields: {
				project_id: PROJECT,
				contact_id: {
					type: "ref",
					to: "contacts.contact",
					people: true,
					about: "Whoever signs in here, or a contact.",
					label: words("Person", "Person"),
					required: true,
				},
				role: {
					type: "choice",
					label: words("Role", "Rolle"),
					start: "member",
					required: true,
					options: {
						lead: words("Lead", "Leitung"),
						member: words("Member", "Mitglied"),
						external: words("External", "Extern"),
					},
				},
				role_name: { ...text("Does", "Aufgabe"), about: "What the person does in the project, in own words." },
			},
		},
		note: {
			label: words("note", "Notiz"),
			plural: words("Notes", "Notizen"),
			internal: true,
			title: "title",
			columns: ["title"],
			sort: { field: "order_index" },
			parent: { entity: "projects.project", field: "project_id" },
			start: async (tx, { project_id }) => ({ order_index: await last(tx, "projects.note", project_id) }),
			prompts: [
				words("Summarise this note", "Diese Notiz zusammenfassen"),
				words("Make tasks of it", "Aufgaben daraus machen"),
			],
			fields: {
				project_id: PROJECT,
				title: text("Title", "Titel"),
				content: { ...text("Content", "Inhalt"), long: true, max: 200_000, about: "Markdown." },
				document: { ...text("Document", "Dokument"), by: "app", about: "The document in Pi it became." },
				order_index: { type: "decimal", decimals: 0, label: words("Position", "Position") },
			},
		},
		cover_image: {
			label: words("cover image", "Titelfoto"),
			plural: words("Cover images", "Titelfotos"),
			title: "name",
			columns: ["name"],
			sort: { field: "created_at" },
			parent: { entity: "projects.project", field: "project_id" },
			fields: {
				project_id: PROJECT,
				name: text("File", "Datei"),
				data: { ...text("Picture", "Bild"), long: true, max: 1_000_000, required: true, about: "A data: address." },
			},
		},
	},
	actions: { import_table: projectImport.action, join_pi_project: joinPiProject },
	looks: { import_table: projectImport.look },
};
