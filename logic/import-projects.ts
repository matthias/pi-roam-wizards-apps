// A table of projects as other programs write it.

import { folded, type StoredRow, words } from "../kit/define.ts";
import { importing, tableImport } from "./import.ts";

export const PROJECT_TABLE = tableImport(
	{
		title: {
			label: words("Title", "Titel"),
			says: /^(titel|title|projekt$|project$|projektname|projekttitel|projectname|projecttitle|name$|bezeichnung)/,
		},
		subtitle: {
			label: words("Subtitle", "Untertitel"),
			says: /^(untertitel|subtitle|beschreibung|description|kurzbeschreibung)/,
		},
		client: {
			label: words("Client", "Kunde"),
			says: /^(kunde|client|customer|auftraggeber|firma|company|kontakt)/,
			unknown: words("left empty", "bleibt leer"),
		},
		start_date: {
			label: words("Start", "Beginn"),
			says: /^(start|beginn|von$|from$|anfang)/,
		},
		end_date: {
			label: words("End", "Ende"),
			says: /^(ende|end$|enddate|bis$|to$|until|deadline|due|faellig|fallig|abschluss)/,
		},
	},
	words("A column has to say the project's title.", "Eine Spalte muss den Titel des Projekts nennen."),
	(has) => has.has("title"),
);

const PROJECT = "projects.project";
const keyOf = (title: unknown, client: unknown) => `${folded(String(title)).trim()} ${client ?? ""}`;

export const projectImport = importing({
	entity: PROJECT,
	takes: PROJECT_TABLE,
	about: "Makes a project of each line, for the client of that name in Contacts. A project of the same title and client is not made again.",
	example: '{"Vorhaben":"title"}',
	run: async (work) => {
		const { tx, outcome } = work;
		const client = await work.contacts();
		const startOf = work.days("start_date");
		const endOf = work.days("end_date");
		const there = new Set((await tx.all(PROJECT)).map(({ title, client_id }: StoredRow) => keyOf(title, client_id)));
		for (const line of work.lines) {
			const { title, subtitle, client: name, start_date, end_date } = line.cells;
			if (title === undefined) {
				work.leave(line, words("no title", "kein Titel"));
				continue;
			}
			const [start, end] = [startOf(start_date), endOf(end_date)];
			const unread = start_date && !start ? start_date : end_date && !end ? end_date : undefined;
			if (unread !== undefined) {
				work.leave(line, words(`"${unread}" is no clear date`, `„${unread}“ ist kein eindeutiges Datum`));
				continue;
			}
			if (start && end && end < start) {
				work.leave(line, words("ends before it starts", "endet vor dem Beginn"));
				continue;
			}
			const client_id = name === undefined ? undefined : client(name);
			if (name !== undefined && client_id === undefined) work.miss("client", name);
			const key = keyOf(title, client_id);
			if (there.has(key)) {
				outcome.there++;
				continue;
			}
			there.add(key);
			await tx.insert(PROJECT, {
				title: title.slice(0, 500),
				subtitle: subtitle?.replace(/\s+/g, " ").slice(0, 500) ?? null,
				client_id: client_id ?? null,
				start_date: start ?? null,
				end_date: end ?? null,
			});
			outcome.made++;
		}
	},
});
