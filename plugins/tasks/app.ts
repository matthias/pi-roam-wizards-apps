// Tasks: what is to be done, taken on by a person or an agent, and what was said about it.

import { type Action, type App, Refused, type Stored, type StoredRow, type Tx, words } from "../../kit/define.ts";
import { taskImport } from "../../logic/import-tasks.ts";
import { CLOSED, STATES } from "../../logic/tasks.ts";

const text = (en: string, de: string) => ({ type: "text", label: words(en, de) }) as const;

async function start(tx: Tx): Promise<Record<string, Stored>> {
	const settings = await tx.only("tasks.settings");
	return { identifier: `${settings.identifier_prefix ?? ""}${await tx.next("tasks.task")}` };
}

/** The chat that works on a task: only an agent has one, and one that starts on a task by itself names its own. */
function chatOf({ who }: Tx, { assignee_kind, status, chat }: StoredRow): Stored {
	if (assignee_kind !== "agent") return null;
	return chat ?? (who.kind === "agent" && status === "in_progress" ? who.id : null);
}

async function settle(tx: Tx, id: string): Promise<void> {
	const task = await tx.get("tasks.task", id);
	if (task === undefined) return;
	// Its agent gave it away: whoever has it now has not begun.
	const left = task.assignee_kind !== "agent" && task.chat !== null && !CLOSED.has(String(task.status));
	const next: Record<string, Stored> = {
		...(left ? { status: "todo" } : {}),
		assignee_kind: task.assignee_kind === "agent" ? "agent" : task.assignee_id ? "person" : "none",
		assignee_id: task.assignee_kind === "agent" ? null : task.assignee_id!,
		chat: chatOf(tx, task),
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

const take: Action = {
	label: words("Take it on", "Übernehmen"),
	about: "Takes a task on for whoever calls: it is theirs and they are working on it, whoever had it before. An agent does this before it begins; the task then follows its chat.",
	on: "task",
	undo: true,
	run: async (tx, { id }) => {
		const task = (await tx.get("tasks.task", id))!;
		if (CLOSED.has(String(task.status)))
			throw new Refused(`"${task.title}" is closed. Set it to todo to open it again.`);
		const { kind, id: who } = tx.who;
		await tx.update("tasks.task", id, {
			...(kind === "person"
				? { assignee_kind: "person", assignee_id: who, chat: null }
				: { assignee_kind: "agent", assignee_id: null, chat: who }),
			status: "in_progress",
		});
		return { entity: "tasks.task", id };
	},
};

export const tasksApp: App = {
	name: "tasks",
	label: words("Tasks", "Aufgaben"),
	intro: words(
		"What is to be done: people and agents work on the same list.",
		"Was zu tun ist: Menschen und Agenten arbeiten an derselben Liste.",
	),
	adds: words("New task", "Neue Aufgabe"),
	about: "What is to be done, one list for people and agents. A task may belong to a project and one of its phases.",
	uses: ["contacts", "projects", "organization"],
	mention: "task",
	entities: {
		task: {
			label: words("task", "Aufgabe"),
			plural: words("Tasks", "Aufgaben"),
			about: [
				"To work on one yourself, run the action take first, then read its comments: they say what was done and decided before. When it is finished, say what came out in a comment of the task and set it to done.",
				"If you need something from the person in this chat, just ask: while you work the status is in_progress, while you wait it is request, both by themselves.",
				"To pass it on, first write a comment: what is done, what is open, where it is. For a person set assignee_kind person and assignee_id. For another agent set assignee_kind agent, chat null and status todo: a person starts it from the list, or you make a session and send its agent the task, which it takes. Then leave it alone. If its chat is not yours any more when you want to change it, somebody else has it.",
			].join("\n"),
			title: "title",
			columns: ["title", "identifier", "status", "assignee_kind", "assignee_id", "project_id"],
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
					type: "choice",
					label: words("Status", "Status"),
					required: true,
					start: "todo",
					options: {
						todo: STATES.todo.label,
						in_progress: STATES.in_progress.label,
						request: STATES.request.label,
						done: STATES.done.label,
						cancelled: STATES.cancelled.label,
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
						agent: words("An agent", "Ein Agent"),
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
				chat: {
					...text("Chat", "Chat"),
					max: 200,
					about: "The chat of the agent that works on it. Set by itself when you start on it.",
				},
				project_id: { type: "ref", to: "projects.project", releases: true, label: words("Project", "Projekt") },
				phase_id: { type: "ref", to: "projects.phase", releases: true, label: words("Phase", "Phase") },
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
			},
		},
	},
	actions: { take, import_table: taskImport.action },
	looks: { import_table: taskImport.look },
};
