// Tasks: what is to be done, by whom, until when, and what was said about it.

import { type App, Refused, type Stored, type Tx, words } from "../../kit/define.ts";
import { taskImport } from "../../logic/import-tasks.ts";
import { CLOSED, statusesOf } from "../../logic/tasks.ts";

const text = (en: string, de: string) => ({ type: "text", label: words(en, de) }) as const;

async function start(tx: Tx): Promise<Record<string, Stored>> {
	const settings = await tx.only("tasks.settings");
	return { identifier: `${settings.identifier_prefix ?? ""}${await tx.next("tasks.task")}` };
}

async function settle(tx: Tx, id: string): Promise<void> {
	const task = await tx.get("tasks.task", id);
	if (task === undefined) return;
	const statuses = statusesOf((await tx.only("tasks.settings")).task_status_definitions, "en").map(({ id }) => id);
	if (!statuses.includes(String(task.status)))
		throw new Refused(`There is no status "${task.status}". There are: ${statuses.join(", ")}.`);
	const next: Record<string, Stored> = {
		assignee_kind: task.assignee_kind === "agent" ? "agent" : task.assignee_id ? "person" : "none",
		assignee_id: task.assignee_kind === "agent" ? null : task.assignee_id!,
		completed_at: CLOSED.has(String(task.status)) ? (task.completed_at ?? tx.at) : null,
	};
	if (task.phase_id) {
		const phase = await tx.get("projects.phase", String(task.phase_id));
		if (phase !== undefined && task.project_id === null) next.project_id = phase.project_id ?? null;
		else if (phase !== undefined && phase.project_id !== task.project_id) next.phase_id = null;
	}
	const changed = Object.entries(next).filter(([field, value]) => (task[field] ?? null) !== value);
	if (changed.length > 0) await tx.update("tasks.task", id, Object.fromEntries(changed));
}

export const tasksApp: App = {
	name: "tasks",
	label: words("Tasks", "Aufgaben"),
	intro: words(
		"What is to be done, by whom and until when, for people and agents.",
		"Was zu tun ist, von wem und bis wann, für Menschen und Agenten.",
	),
	adds: words("New task", "Neue Aufgabe"),
	about: "What is to be done, by whom and until when. A task may belong to a project and one of its phases.",
	uses: ["contacts", "projects", "organization"],
	mention: "task",
	entities: {
		task: {
			label: words("task", "Aufgabe"),
			plural: words("Tasks", "Aufgaben"),
			about: "Say how a piece of work went in a comment of the task, and set its status.",
			title: "title",
			columns: ["title", "identifier", "status", "priority", "assignee_id", "due_date", "project_id"],
			sort: { field: "updated_at", down: true },
			prompts: [
				words("Do this task", "Diese Aufgabe erledigen"),
				words("Split it into smaller tasks", "In kleinere Aufgaben teilen"),
				words("Say what is missing to start", "Sagen, was zum Start fehlt"),
			],
			start,
			settle,
			fields: {
				title: { ...text("Title", "Titel"), required: true },
				identifier: { ...text("Number", "Nummer"), by: "app" },
				description: { ...text("Description", "Beschreibung"), long: true },
				status: {
					...text("Status", "Status"),
					required: true,
					start: "todo",
					about: "backlog, todo, in_progress, in_review, request, done, cancelled, blocked, or one from settings.task_status_definitions",
				},
				priority: {
					type: "choice",
					label: words("Priority", "Priorität"),
					required: true,
					start: "medium",
					options: {
						critical: words("Critical", "Kritisch"),
						high: words("High", "Hoch"),
						medium: words("Medium", "Mittel"),
						low: words("Low", "Niedrig"),
					},
				},
				assignee_kind: {
					type: "choice",
					label: words("Done by", "Erledigt von"),
					required: true,
					start: "none",
					options: {
						none: words("Nobody yet", "Noch niemand"),
						person: words("A person", "Eine Person"),
						agent: words("The agent", "Der Agent"),
					},
					about: "A person comes with assignee_id; to give a task from the agent to a person, set both.",
				},
				assignee_id: {
					type: "ref",
					to: "contacts.contact",
					people: true,
					label: words("Assigned to", "Zugewiesen an"),
					about: "Whoever signs in here, or a contact.",
				},
				collaborators: {
					...text("Working along", "Mitarbeitende"),
					max: 2_000,
					about: "Ids as in assignee_id, comma-separated, without spaces.",
				},
				due_date: { type: "date", label: words("Due", "Fällig") },
				project_id: { type: "ref", to: "projects.project", releases: true, label: words("Project", "Projekt") },
				phase_id: { type: "ref", to: "projects.phase", releases: true, label: words("Phase", "Phase") },
				hours: { type: "decimal", decimals: 2, label: words("Planned hours", "Geplante Stunden") },
				discipline: {
					...text("Discipline", "Disziplin"),
					about: "A name from the organization's disciplines (organization.discipline).",
				},
				order_index: {
					type: "decimal",
					decimals: 0,
					label: words("Place in the phase", "Platz in der Phase"),
					start: 0,
				},
				completed_at: { ...text("Closed at", "Abgeschlossen am"), by: "app", derived: true },
			},
		},
		comment: {
			label: words("comment", "Kommentar"),
			plural: words("Comments", "Kommentare"),
			title: "content",
			columns: ["content", "author"],
			sort: { field: "created_at" },
			parent: { entity: "tasks.task", field: "task_id" },
			start: async (tx) => ({ author: tx.who.name, author_kind: tx.who.kind === "person" ? "person" : "agent" }),
			fields: {
				task_id: { type: "ref", to: "tasks.task", label: words("Task", "Aufgabe"), required: true },
				content: { ...text("Comment", "Kommentar"), long: true, required: true, about: "Markdown." },
				author: { ...text("From", "Von"), by: "app" },
				author_kind: {
					type: "choice",
					label: words("Written by", "Geschrieben von"),
					by: "app",
					options: { person: words("a person", "einer Person"), agent: words("an agent", "einem Agenten") },
				},
			},
		},
		settings: {
			label: words("task settings", "Aufgaben-Einstellungen"),
			plural: words("Task settings", "Aufgaben-Einstellungen"),
			title: "identifier_prefix",
			single: true,
			columns: ["identifier_prefix"],
			sort: { field: "identifier_prefix" },
			fields: {
				identifier_prefix: { ...text("Numbers start with", "Nummern beginnen mit"), start: "T-" },
				task_status_definitions: {
					...text("States", "Status"),
					long: true,
					about: 'JSON: [{"id","label","color","locked"}]; empty: the usual ones. The locked ones stay.',
				},
			},
		},
	},
	actions: { import_table: taskImport.action },
	looks: { import_table: taskImport.look },
};
