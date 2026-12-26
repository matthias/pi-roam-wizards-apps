// Time: who worked how long on what, and reports of it. The invoices app bills it.

import { type App, type Field, Refused, type Stored, type StoredRow, type Tx, words } from "../../kit/define.ts";
import { timeImport } from "../../logic/import-time.ts";

const text = (en: string, de: string) => ({ type: "text", label: words(en, de) }) as const;
const PERSON = {
	type: "ref",
	to: "contacts.contact",
	people: true,
	label: words("Person", "Person"),
	required: true,
	about: "Whoever signs in here, or a contact of the role team. A person logging their own time leaves it out.",
} as const;

/** The person writing; none for an agent. */
const oneself = ({ who }: Tx): string | null => (who.kind === "person" ? who.id : null);

/** What time is spent on: a task, a phase or a project, or in words what has no record. */
const TARGET = {
	project_id: { type: "ref", to: "projects.project", label: words("Project", "Projekt") },
	phase_id: { type: "ref", to: "projects.phase", label: words("Phase", "Phase") },
	task_id: { type: "ref", to: "tasks.task", label: words("Task", "Aufgabe") },
	manual_project_title: {
		...text("Project in words", "Projekt in Worten"),
		about: "Only for work on a project that has no record.",
	},
	manual_phase_title: text("Phase in words", "Phase in Worten"),
	manual_task_title: text("Task in words", "Aufgabe in Worten"),
	discipline: {
		...text("Discipline", "Disziplin"),
		about: "A name from the organization's disciplines (organization.discipline): it says the hourly rate.",
	},
} as const satisfies Record<string, Field>;

/** The project and phase a task or a phase belongs to. */
async function targetOf(tx: Tx, row: StoredRow): Promise<Record<string, Stored>> {
	const next: Record<string, Stored> = {};
	const task = row.task_id ? await tx.get("tasks.task", String(row.task_id)) : undefined;
	if (task?.project_id) Object.assign(next, { project_id: task.project_id, phase_id: task.phase_id ?? null });
	const phase = next.phase_id === undefined ? row.phase_id : next.phase_id;
	const known = phase ? await tx.get("projects.phase", String(phase)) : undefined;
	if (known !== undefined) next.project_id = known.project_id ?? null;
	return next;
}

async function workOf(tx: Tx, row: StoredRow): Promise<string> {
	// What is gone, or in an app that is, keeps the name it had.
	const called = async (entity: "tasks.task" | "projects.phase" | "projects.project", field: string) =>
		row[field] ? ((await tx.get(entity, String(row[field])))?.title ?? row[`${field}_title`]) : undefined;
	const work =
		(await called("tasks.task", "task_id")) ??
		row.manual_task_title ??
		(await called("projects.phase", "phase_id")) ??
		row.manual_phase_title ??
		(await called("projects.project", "project_id")) ??
		row.manual_project_title;
	return String(work ?? "–");
}

const change = async (tx: Tx, entity: "time.entry" | "time.line", row: StoredRow, next: Record<string, Stored>) => {
	const changed = Object.entries(next).filter(([field, value]) => (row[field] ?? null) !== value);
	if (changed.length > 0) await tx.update(entity, row.id, Object.fromEntries(changed));
};

/** What an invoice bills of an entry; none without the invoices app. */
const billedOf = async (tx: Tx, id: string): Promise<StoredRow | undefined> =>
	(await tx.all("invoices.billed_time", { entry_id: id }))[0];

const ON_INVOICE = "This time is on an invoice. Take it off the draft or cancel the invoice first.";

async function settle(tx: Tx, id: string): Promise<void> {
	const entry = (await tx.get("time.entry", id))!;
	if (Number(entry.hours) <= 0 || Number(entry.hours) > 2_400)
		throw new Refused("An entry has more than 0 and at most 24 hours.");
	if (entry.start_time !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(entry.start_time)))
		throw new Refused('"start_time" is a time like 09:30.');
	const billed = await billedOf(tx, id);
	if (billed !== undefined) {
		const same =
			entry.billable === 1 &&
			(["hours", "date", "project_id"] as const).every((field) => billed[field] === entry[field]);
		if (!same) throw new Refused(ON_INVOICE);
	}
	const target = billed === undefined ? await targetOf(tx, entry) : {};
	await change(tx, "time.entry", entry, { ...target, work: await workOf(tx, { ...entry, ...target }) });
}

export const timeApp: App = {
	name: "time",
	label: words("Time", "Zeiterfassung"),
	intro: words(
		"Hours worked, in a week table and a calendar, with reports.",
		"Gearbeitete Stunden in Wochentabelle und Kalender, mit Berichten.",
	),
	adds: words("Track time", "Zeit erfassen"),
	about:
		"Hours worked, by person, day and what they were spent on. To bill them, the invoices app has the action " +
		"from_time.",
	uses: ["contacts", "projects", "tasks", "invoices", "organization"],
	entities: {
		entry: {
			label: words("time entry", "Zeiteintrag"),
			plural: words("Time entries", "Zeiteinträge"),
			about:
				"Give the task, or the phase, or the project it was spent on: what that belongs to is filled in. Sum up " +
				"hours by finding the entries of a time span (date at least, date at most).",
			title: "work",
			columns: ["work", "date", "hours", "person_id", "project_id", "discipline", "billable"],
			sort: { field: "date", down: true },
			prompts: [
				words("Write the note in more detail", "Die Notiz ausführlicher schreiben"),
				words("Split it in two", "In zwei teilen"),
			],
			start: async (tx, { person_id, date }) => ({
				person_id: person_id ?? oneself(tx),
				date: date ?? tx.today,
			}),
			settle,
			goes: async (tx, { id }) => {
				if ((await billedOf(tx, id)) !== undefined) throw new Refused(ON_INVOICE);
			},
			fields: {
				work: { ...text("Work", "Tätigkeit"), max: 1_000, by: "app", derived: true },
				date: { type: "date", label: words("Date", "Datum"), required: true },
				hours: { type: "decimal", decimals: 2, label: words("Hours", "Stunden"), required: true },
				start_time: { ...text("From", "Von"), about: "HH:MM; empty: only the hours are known." },
				person_id: PERSON,
				...TARGET,
				notes: { ...text("Notes", "Notizen"), long: true, about: "What was done." },
				billable: { type: "bool", label: words("Billable", "Verrechenbar"), start: 1 },
			},
		},
		line: {
			label: words("week line", "Wochenzeile"),
			plural: words("Week lines", "Wochenzeilen"),
			about: "An empty line somebody keeps in their week table to fill in. Logging time needs none.",
			title: "work",
			columns: ["work", "week_start", "person_id"],
			sort: { field: "created_at" },
			start: async (tx, { person_id }) => ({ person_id: person_id ?? oneself(tx) }),
			settle: async (tx, id) => {
				const line = (await tx.get("time.line", id))!;
				if (new Date(`${line.week_start}T00:00:00Z`).getUTCDay() !== 1)
					throw new Refused('"week_start" is a Monday.');
				const target = await targetOf(tx, line);
				await change(tx, "time.line", line, { ...target, work: await workOf(tx, { ...line, ...target }) });
			},
			fields: {
				work: { ...text("Work", "Tätigkeit"), max: 1_000, by: "app", derived: true },
				person_id: PERSON,
				week_start: { type: "date", label: words("Monday", "Montag"), required: true },
				...TARGET,
			},
		},
		report: {
			label: words("time report", "Zeitbericht"),
			plural: words("Time reports", "Zeitberichte"),
			about: "A saved question to the entries: which ones, and grouped how. The hours are counted when it is opened.",
			title: "title",
			columns: ["title", "group_by", "updated_at"],
			sort: { field: "updated_at", down: true },
			prompts: [words("Summarise this report", "Diesen Bericht zusammenfassen")],
			fields: {
				title: { ...text("Title", "Titel"), required: true },
				notes: { ...text("Notes", "Notizen"), long: true },
				group_by: {
					...text("Grouped by", "Gruppiert nach"),
					start: "project",
					about: "Comma-separated, outermost first: client, project, phase, task, user, discipline, day, week, month, quarter.",
				},
				filters: {
					...text("Filters", "Filter"),
					long: true,
					about:
						'JSON: {"date_preset":"month"} or {"date_from","date_to"}; project_ids, phase_ids, task_ids, ' +
						'user_ids (person_id of the entries), client_names, disciplines as lists; report_type "aggregations" or "entries".',
				},
			},
		},
		snapshot: {
			label: words("report version", "Berichtsstand"),
			plural: words("Report versions", "Berichtsstände"),
			about: "A report as it was on a day, kept as it is.",
			title: "version_label",
			columns: ["version_label", "as_of_date", "total_hours"],
			sort: { field: "as_of_date", down: true },
			parent: { entity: "time.report", field: "report_id" },
			fields: {
				report_id: { type: "ref", to: "time.report", label: words("Report", "Bericht"), required: true },
				version_label: { ...text("Name", "Name"), required: true },
				as_of_date: { type: "date", label: words("As of", "Stand"), required: true },
				total_hours: { type: "decimal", decimals: 2, label: words("Hours", "Stunden") },
				author: { ...text("From", "Von"), by: "app" },
				payload: { ...text("Content", "Inhalt"), long: true, max: 1_000_000, about: "JSON." },
			},
			start: async (tx) => ({ author: tx.who.name }),
		},
	},
	actions: { import_table: timeImport.action },
	looks: { import_table: timeImport.look },
};
