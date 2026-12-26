// Logged time as a draft invoice.

import { type Done, Refused, type Stored, type StoredRow, type Tx } from "../../kit/define.ts";
import { dateIn, senderOf } from "./document.ts";
import { escaped } from "./rich.ts";

/** The time of `projects` in the span that is billable and on no invoice, oldest first. */
async function openTime(tx: Tx, projects: readonly StoredRow[], from: string, to: string): Promise<StoredRow[]> {
	const open: StoredRow[] = [];
	for (const { id } of projects)
		for (const entry of await tx.all("time.entry", { project_id: id, billable: 1 })) {
			if (String(entry.date) < from || String(entry.date) > to) continue;
			if ((await tx.all("invoices.billed_time", { entry_id: entry.id })).length === 0) open.push(entry);
		}
	return open.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

async function projectsOf(
	tx: Tx,
	{ client, project }: Readonly<Record<string, Stored>>,
): Promise<readonly StoredRow[]> {
	if (project) {
		const one = await tx.get("projects.project", String(project));
		if (one === undefined) throw new Refused("This project is gone");
		if (!one.client_id) throw new Refused(`The project "${one.title}" has no client to bill.`);
		if (client && client !== one.client_id) throw new Refused(`The project "${one.title}" is another client's.`);
		return [one];
	}
	if (!client) throw new Refused("Say whom to bill: a client or a project.");
	return tx.all("projects.project", { client_id: client });
}

export async function billTime(tx: Tx, input: Readonly<Record<string, Stored>>): Promise<Done> {
	const [from, to] = [String(input.from), String(input.to)];
	if (to < from) throw new Refused("The time span ends before it starts.");
	const projects = await projectsOf(tx, input);
	const entries = await openTime(tx, projects, from, to);
	if (entries.length === 0) throw new Refused("There is no open billable time in this span.");
	const billed = projects.filter(({ id }) => entries.some(({ project_id }) => project_id === id));
	const sender = await senderOf(tx, "invoices.settings");
	const de = sender.language === "de";
	const [first, last] = [dateIn(sender, entries[0]!.date), dateIn(sender, entries.at(-1)!.date)];
	const invoice = await tx.insert("invoices.invoice", {
		title: billed.length === 1 ? billed[0]!.title! : de ? "Leistungen nach Aufwand" : "Work by the hour",
		client_id: projects[0]!.client_id!,
		service_period: first === last ? first : `${first} – ${last}`,
	});
	const rates = new Map((await tx.all("organization.discipline")).map(({ name, rate }) => [name, Number(rate ?? 0)]));
	let free = 0;
	for (const project of billed) {
		if (billed.length > 1)
			await tx.insert("invoices.block", { invoice_id: invoice, type: "headline", title: project.title! });
		const own = entries.filter(({ project_id }) => project_id === project.id);
		for (const discipline of new Set(own.map((entry) => entry.discipline ?? null))) {
			const time = own.filter((entry) => (entry.discipline ?? null) === discipline);
			const works = [...new Set(time.map(({ work }) => String(work)))].filter((work) => work !== project.title);
			const rate = rates.get(discipline) ?? 0;
			if (rate === 0) free++;
			const block = await tx.insert("invoices.block", {
				invoice_id: invoice,
				title: discipline ?? (de ? "Stunden" : "Hours"),
				content:
					works.length === 0 ? null : `<ul>${works.map((work) => `<li>${escaped(work)}</li>`).join("")}</ul>`,
				// Hours have two places, quantities three.
				amount: time.reduce((sum, { hours }) => sum + Number(hours), 0) * 10,
				unit: "h",
				cost_per_item: rate,
			});
			for (const { id, project_id, date, work, hours } of time)
				await tx.insert("invoices.billed_time", {
					block_id: block,
					entry_id: id,
					project_id: project_id!,
					date: date!,
					work: work!,
					hours: hours!,
				});
		}
	}
	const note =
		free === 0
			? undefined
			: `${free} of its positions have no price: their hours have no discipline, or it has no rate.`;
	return { entity: "invoices.invoice", id: invoice, ...(note === undefined ? {} : { note }) };
}
