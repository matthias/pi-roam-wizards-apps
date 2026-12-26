// A table of hours as other programs write it: Toggl, Clockify, Harvest, or a sheet kept by hand.

import { folded, type Stored, type StoredRow, words } from "../kit/define.ts";
import { byName, counted, hoursIn, importing, PEOPLE, tableImport, timeIn, yesIn } from "./import.ts";

const AS_TEXT = words("stays as text in the entry", "steht als Text im Eintrag");

export const TIME_TABLE = tableImport(
	{
		date: {
			label: words("Date", "Datum"),
			says: /^(datum|date$|tag$|day$|startdate|startdatum|spentdate|am$)/,
		},
		hours: {
			label: words("Hours", "Stunden"),
			says: /^(stunden(?!satz)|hours|dauer|duration|zeit$|aufwand|std$|h$)/,
		},
		start_time: {
			label: words("From", "Von"),
			says: /^(starttime|startzeit|von$|from$|beginn|start$)/,
		},
		end_time: {
			label: words("Until", "Bis"),
			says: /^(endtime|endzeit|bis$|to$|until$|ende$|end$)/,
		},
		person: {
			label: words("Person", "Person"),
			says: /^(person|mitarbeiter|user$|username|benutzer|name$|wer$|employee|member|teammember)/,
			unknown: words("their lines are left out", "ihre Zeilen bleiben draußen"),
		},
		project: {
			label: words("Project", "Projekt"),
			says: /^(projekt(?!nummer|nr|id)|project(?!code|id|number))/,
			unknown: AS_TEXT,
		},
		phase: { label: words("Phase", "Phase"), says: /^phase/, unknown: AS_TEXT },
		task: {
			label: words("Task", "Aufgabe"),
			says: /^(aufgabe|task(?!id)|tatigkeit|taetigkeit|activity)/,
			unknown: AS_TEXT,
		},
		discipline: {
			label: words("Discipline", "Disziplin"),
			says: /^(disziplin|discipline|gewerk|leistungsart|service$)/,
		},
		notes: {
			label: words("Notes", "Notizen"),
			says: /^(notiz|notes?$|beschreibung|description|bemerkung|kommentar|comment|text$)/,
		},
		billable: {
			label: words("Billable", "Verrechenbar"),
			says: /^(verrechenbar|abrechenbar|billable$|fakturierbar)/,
		},
	},
	words(
		"Columns have to say the day, and the hours or from when until when.",
		"Spalten müssen den Tag nennen, und die Stunden oder von wann bis wann.",
	),
	(has) => has.has("date") && (has.has("hours") || (has.has("start_time") && has.has("end_time"))),
);

const ENTRY = "time.entry";
const keyOf = (row: Readonly<Record<string, Stored | undefined>>, project: Stored | undefined) =>
	[row.person_id, row.date, row.hours, row.start_time, project, row.notes]
		.map((one) =>
			folded(String(one ?? ""))
				.replace(/\s+/g, " ")
				.trim(),
		)
		.join("|");

/** From `09:30` until `11:00` is 1.5 hours; past midnight too. */
function between(from: string, to: string): number {
	const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
	return Math.round((((minutes(to) - minutes(from) + 1_440) % 1_440) / 60) * 100) / 100;
}

export const timeImport = importing({
	entity: ENTRY,
	takes: TIME_TABLE,
	about: "Logs the hours of each line. Projects, phases, tasks and people are found by their names; without a person's column they are the hours of whoever imports. An entry that is there already is not made again.",
	example: '{"Wann":"date","Std.":"hours"}',
	input: PEOPLE,
	run: async (work) => {
		const { tx, outcome } = work;
		const personOf = await work.people();
		const dayOf = work.days("date");
		const projects = await tx.all("projects.project");
		const project = byName(projects, ({ title }) => [title]);
		const titles = new Map(projects.map(({ id, title }) => [id, String(title)]));
		const within = async (entity: "projects.phase" | "tasks.task") => {
			const rows = await tx.all(entity);
			const byId = new Map(rows.map((row) => [row.id, row]));
			const inProject = new Map<string, (name: string) => string | undefined>();
			const of = Map.groupBy(rows, ({ project_id }) => String(project_id ?? ""));
			for (const [id, some] of of)
				inProject.set(
					id,
					byName(some, ({ title }) => [title]),
				);
			const anywhere = byName(rows, ({ title }) => [title]);
			return (name: string, cell: string | undefined, id: string | undefined): StoredRow | undefined => {
				// One of another project than the line says is another one.
				const found = cell === undefined ? anywhere(name) : inProject.get(id ?? "-")?.(name);
				return found === undefined ? undefined : byId.get(found);
			};
		};
		const [phaseIn, taskIn] = [await within("projects.phase"), await within("tasks.task")];
		const wasThere = counted(
			(await tx.all(ENTRY)).map((row) =>
				keyOf(row, (row.project_id && titles.get(String(row.project_id))) || row.manual_project_title),
			),
		);

		for (const line of work.lines) {
			const { cells } = line;
			const date = dayOf(cells.date);
			if (date === undefined) {
				const day = cells.date;
				work.leave(
					line,
					day === undefined
						? words("no date", "kein Datum")
						: words(`"${day}" is no clear date`, `„${day}“ ist kein eindeutiges Datum`),
				);
				continue;
			}
			const [from, to] = [timeIn(cells.start_time ?? ""), timeIn(cells.end_time ?? "")];
			const hours = cells.hours === undefined ? from && to && between(from, to) : hoursIn(cells.hours);
			if (!hours || hours > 24) {
				work.leave(line, words("no hours up to 24", "keine Stunden bis 24"));
				continue;
			}
			const person_id =
				cells.person === undefined ? (tx.who.kind === "person" ? tx.who.id : undefined) : personOf(cells.person);
			if (person_id === undefined) {
				if (cells.person !== undefined) work.miss("person", cells.person);
				work.leave(line, words("the person is not here", "die Person gibt es hier nicht"));
				continue;
			}
			const project_id = cells.project === undefined ? undefined : project(cells.project);
			if (cells.project !== undefined && project_id === undefined) work.miss("project", cells.project);
			const task = cells.task === undefined ? undefined : taskIn(cells.task, cells.project, project_id);
			if (cells.task !== undefined && task === undefined) work.miss("task", cells.task);
			const phase = cells.phase === undefined ? undefined : phaseIn(cells.phase, cells.project, project_id);
			if (cells.phase !== undefined && phase === undefined) work.miss("phase", cells.phase);
			const billable = yesIn(cells.billable);
			const title = (cell: string | undefined, found: unknown) =>
				cell === undefined || found !== undefined ? null : cell.replace(/\s+/g, " ").slice(0, 500);
			const values = {
				person_id,
				date,
				hours: Math.round(hours * 100),
				start_time: from ?? null,
				project_id: project_id ?? null,
				phase_id: phase?.id ?? null,
				task_id: task?.id ?? null,
				manual_project_title: title(cells.project, project_id),
				manual_phase_title: title(cells.phase, phase),
				manual_task_title: title(cells.task, task),
				discipline: cells.discipline?.slice(0, 500) ?? null,
				notes: cells.notes?.slice(0, 20_000) ?? null,
				...(billable === undefined ? {} : { billable: billable === "yes" ? 1 : 0 }),
			};
			const belongs = String(project_id ?? task?.project_id ?? phase?.project_id ?? "");
			if (wasThere(keyOf(values, titles.get(belongs) ?? values.manual_project_title))) {
				outcome.there++;
				continue;
			}
			await tx.insert(ENTRY, values);
			outcome.made++;
		}
	},
});
