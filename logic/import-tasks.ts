// A table of tasks as other programs write it.

import { folded, type Stored, words } from "../kit/define.ts";
import { byName, choiceIn, counted, dayIn, importing, PEOPLE, tableImport } from "./import.ts";
import { STATES } from "./tasks.ts";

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
		assignee: {
			label: words("Assigned to", "Zugewiesen an"),
			says: /^(zugewiesen|zustandig|zustaendig|verantwortlich|assigned|assignee(?!e?mail)|bearbeiter|person$|wer$|owner|responsible)/,
			unknown: EMPTY,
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
	},
	words("A column has to say the task's title.", "Eine Spalte muss den Titel der Aufgabe nennen."),
	(has) => has.has("title"),
);

/** What other programs call the usual states. */
const CALLED: Readonly<Record<string, readonly string[]>> = {
	todo: [
		"backlog",
		"ideen",
		"ideas",
		"später",
		"someday",
		"zu erledigen",
		"to do",
		"todo",
		"offen",
		"open",
		"neu",
		"new",
		"nicht begonnen",
		"not started",
		"nein",
		"no",
		"false",
		"falsch",
		"0",
	],
	in_progress: [
		"in progress",
		"in Bearbeitung",
		"laufend",
		"doing",
		"begonnen",
		"gestartet",
		"started",
		"active",
		"aktiv",
		"wip",
	],
	request: [
		"in review",
		"zur Prüfung",
		"review",
		"Prüfung",
		"in Prüfung",
		"zu prüfen",
		"testing",
		"blocked",
		"blockiert",
		"wartet",
		"wartend",
		"waiting",
		"on hold",
		"pausiert",
		"Anfrage",
		"request",
	],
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
};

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
		const names = Object.entries(STATES).map(([id, { label }]) => [
			id,
			[id, label.en, label.de, ...(CALLED[id] ?? [])],
		]);
		const named = choiceIn(Object.fromEntries(names) as Record<string, string[]>);
		// "Completed at" of other programs holds the day.
		const statusIn = (cell: string) => named(cell) ?? (dayIn(cell, "day") ? "done" : undefined);
		const wasThere = counted((await tx.all(TASK)).map(({ title, project_id }) => keyOf(title, project_id)));

		for (const line of work.lines) {
			const { cells } = line;
			if (cells.title === undefined) {
				work.leave(line, words("no title", "kein Titel"));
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
				project_id,
				phase_id: found("phase", (name) => phaseOf.get(project_id ?? "")?.(name)),
				status: found("status", statusIn),
				assignee_id: found("assignee", person),
			};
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
