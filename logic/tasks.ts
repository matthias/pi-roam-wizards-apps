// The states a task goes through: the ones every organization starts with, and those an organization keeps in its settings.

import { type Words, words } from "../kit/define.ts";

export type TaskStatus = {
	readonly id: string;
	readonly label: string;
	readonly color: string;
	readonly locked?: boolean;
};

/** What an organization starts with. The locked ones stay: the app itself writes or reads them. */
export const STATUSES: readonly {
	readonly id: string;
	readonly label: Words;
	readonly color: string;
	readonly locked: boolean;
}[] = [
	{ id: "backlog", label: words("Backlog", "Backlog"), color: "slate", locked: true },
	{ id: "todo", label: words("To do", "Zu erledigen"), color: "blue", locked: true },
	{ id: "in_progress", label: words("In progress", "In Arbeit"), color: "orange", locked: true },
	{ id: "in_review", label: words("In review", "Zur Prüfung"), color: "purple", locked: true },
	{ id: "request", label: words("Request", "Anfrage"), color: "orange", locked: false },
	{ id: "done", label: words("Done", "Erledigt"), color: "green", locked: true },
	{ id: "cancelled", label: words("Cancelled", "Abgebrochen"), color: "zinc", locked: true },
	{ id: "blocked", label: words("Blocked", "Blockiert"), color: "red", locked: true },
];

/** A task in one of these needs nobody any more. */
export const CLOSED: ReadonlySet<string> = new Set(["done", "cancelled"]);

/** The states kept in the settings as JSON; the ones an organization starts with when there are none. */
export function statusesOf(kept: unknown, language: keyof Words): TaskStatus[] {
	if (typeof kept === "string" && kept !== "") {
		try {
			const list = JSON.parse(kept) as TaskStatus[];
			if (Array.isArray(list) && list.length > 0) return list;
		} catch {
			// Written by hand and broken: the usual ones.
		}
	}
	return STATUSES.map((status) => ({ ...status, label: status.label[language] }));
}
