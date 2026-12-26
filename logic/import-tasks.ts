// A table of tasks as other programs write it.

import { folded, type Stored, words } from "../kit/define.ts";
import { byName, choiceIn, counted, dayIn, hoursIn, importing, PEOPLE, tableImport } from "./import.ts";
import { statusesOf } from "./tasks.ts";

const EMPTY = words("left empty", "bleibt leer");
const USUAL = words("the usual one instead", "stattdessen der übliche Wert");

export const TASK_TABLE = tableImport(
	{
		title: {
			label: words("Title", "Titel"),
			says: /^(titel|title|aufgabe$|aufgaben$|task$|taskname|name$|summary|betreff|subject|todo$|content$|zusammenfassung|was$)/,
		},
		description: {
			label: words("Description", "Beschreibung"),
			says: /^(beschreibung|description|notiz|notes?$|details|bemerkung|kommentar$)/,
		},
		status: {
			label: words("Status", "Status"),
			says: /^(status|state$|stand$|erledigt|completed|done$|abgeschlossen|fortschritt|progress$)/,
			unknown: USUAL,
		},
		priority: {
			label: words("Priority", "Priorität"),
			says: /^(prioritat|prioritaet|priority|prio$|wichtigkeit)/,
			unknown: USUAL,
		},
		assignee: {
			label: words("Assigned to", "Zugewiesen an"),
			says: /^(zugewiesen|zustandig|zustaendig|verantwortlich|assigned|assignee(?!e?mail)|bearbeiter|person$|wer$|owner|responsible)/,
			unknown: EMPTY,
		},
		due_date: {
			label: words("Due", "Fällig"),
			says: /^(fallig|faellig|due|deadline|termin|frist|bis$|enddatum|enddate)/,
		},
		project: {
			label: words("Project", "Projekt"),
			says: /^(projekt(?!nummer|nr|id)|project(?!key|id|number|code|type|lead))/,
			unknown: EMPTY,
		},
		phase: {
			label: words("Phase", "Phase"),
			says: /^(phase|milestone|meilenstein)/,
			unknown: EMPTY,
		},
		hours: {
			label: words("Planned hours", "Geplante Stunden"),
			says: /^(stunden|hours|aufwand|estimate|schatzung|schaetzung|geplantestunden|plannedhours|geplant$)/,
		},
		discipline: {
			label: words("Discipline", "Disziplin"),
			says: /^(disziplin|discipline|gewerk|leistung$)/,
		},
	},
	words("A column has to say the task's title.", "Eine Spalte muss den Titel der Aufgabe nennen."),
	(has) => has.has("title"),
);

/** What other programs call the usual states. */
const STATES: Readonly<Record<string, readonly string[]>> = {
	backlog: ["ideen", "ideas", "später", "someday"],
	todo: [
		"offen",
		"open",
		"neu",
		"new",
		"nicht begonnen",
		"not started",
		"geplant",
		"nein",
		"no",
		"false",
		"falsch",
		"0",
	],
	in_progress: ["in Bearbeitung", "laufend", "doing", "begonnen", "gestartet", "started", "active", "aktiv", "wip"],
	in_review: ["review", "Prüfung", "in Prüfung", "zu prüfen", "testing"],
	done: [
		"fertig",
		"abgeschlossen",
		"completed",
		"complete",
		"closed",
		"geschlossen",
		"resolved",
		"ja",
		"yes",
		"true",
		"wahr",
		"x",
		"1",
		"100",
		"100%",
	],
	cancelled: ["canceled", "storniert", "verworfen", "won't do", "entfällt"],
	blocked: ["wartet", "wartend", "waiting", "on hold", "pausiert"],
};

const priorityIn = choiceIn({
	critical: ["kritisch", "urgent", "dringend", "sehr hoch", "highest", "p1"],
	high: ["hoch", "wichtig", "p2"],
	medium: ["mittel", "normal", "p3"],
	low: ["niedrig", "gering", "lowest", "sehr niedrig", "p4"],
});

const TASK = "tasks.task";
const keyOf = (title: unknown, project: unknown) => `${folded(String(title)).trim()} ${project ?? ""}`;

export const taskImport = importing({
	entity: TASK,
	takes: TASK_TABLE,
	about: "Makes a task of each line. Projects, phases and people are found by their names. A task of the same title and project is not made again.",
	example: '{"Was":"title"}',
	input: PEOPLE,
	run: async (work) => {
		const { tx, outcome } = work;
		const person = await work.people();
		const projects = await tx.all("projects.project");
		const project = byName(projects, ({ title }) => [title]);
		const phases = await tx.all("projects.phase");
		const phaseOf = new Map(
			projects.map(({ id }) => [
				id,
				byName(
					phases.filter(({ project_id }) => project_id === id),
					({ title }) => [title],
				),
			]),
		);
		const due = work.days("due_date");
		const kept = (await tx.only("tasks.settings")).task_status_definitions;
		const [english, german] = [statusesOf(kept, "en"), statusesOf(kept, "de")];
		// What an organization calls its own states comes last: it counts more than the usual words.
		const usual = english.map(({ id }) => [id, STATES[id] ?? []] as const);
		const named = [...english, ...german].map(({ id, label }) => [id, [label]] as const);
		const [other, own] = [usual, named].map((of) => {
			const all: Record<string, string[]> = {};
			for (const [id, names] of of) all[id] = [...(all[id] ?? []), ...names];
			return choiceIn(all);
		}) as [ReturnType<typeof choiceIn>, ReturnType<typeof choiceIn>];
		// "Completed at" of other programs holds the day.
		const statusIn = (cell: string) => own(cell) ?? other(cell) ?? (dayIn(cell, "day") ? "done" : undefined);
		const wasThere = counted((await tx.all(TASK)).map(({ title, project_id }) => keyOf(title, project_id)));

		for (const line of work.lines) {
			const { cells } = line;
			if (cells.title === undefined) {
				work.leave(line, words("no title", "kein Titel"));
				continue;
			}
			const due_date = due(cells.due_date);
			if (cells.due_date !== undefined && due_date === undefined) {
				const day = cells.due_date;
				work.leave(line, words(`"${day}" is no clear date`, `„${day}“ ist kein eindeutiges Datum`));
				continue;
			}
			const found = <T>(field: string, find: (cell: string) => T | undefined): T | undefined => {
				const cell = cells[field];
				const value = cell === undefined ? undefined : find(cell);
				if (cell !== undefined && value === undefined) work.miss(field, cell);
				return value;
			};
			const project_id = found("project", project);
			const values: Record<string, Stored | undefined> = {
				title: cells.title.replace(/\s+/g, " ").slice(0, 500),
				description: cells.description?.slice(0, 20_000),
				due_date,
				project_id,
				phase_id: found("phase", (name) => phaseOf.get(project_id ?? "")?.(name)),
				status: found("status", statusIn),
				priority: found("priority", priorityIn),
				assignee_id: found("assignee", person),
				discipline: cells.discipline?.slice(0, 500),
			};
			const hours = hoursIn(cells.hours ?? "");
			if (hours !== undefined) values.hours = Math.round(hours * 100);
			if (wasThere(keyOf(values.title, project_id))) {
				outcome.there++;
				continue;
			}
			await tx.insert(
				TASK,
				Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as Record<
					string,
					Stored
				>,
			);
			outcome.made++;
		}
	},
});
