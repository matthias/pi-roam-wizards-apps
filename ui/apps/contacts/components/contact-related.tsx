import { useState } from "react";
import type { App, PlainRow } from "../../../../kit/define.ts";
import { dateText, decimal, shownValue } from "../../../../kit/format.ts";
import { invoicesApp } from "../../../../plugins/invoices/app.ts";
import { offersApp } from "../../../../plugins/offers/app.ts";
import { projectsApp } from "../../../../plugins/projects/app.ts";
import { language, useTranslation } from "../../../platform/i18n.ts";
import { useQuery } from "../../../platform/query.ts";
import { allOf, isThere, records } from "../../../platform/records.ts";
import { Link } from "../../../platform/router.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Card } from "../../../ui-core/components/ui/card.tsx";
import type { ContactListItem } from "../src/schema/types.ts";

/** What of an app can be for a contact, and which of its fields say when, what and how much. */
const RELATED: readonly {
	readonly app: App;
	readonly entity: string;
	readonly date: string;
	readonly number?: string;
}[] = [
	{ app: offersApp, entity: "offer", date: "offer_date", number: "offer_number" },
	{ app: invoicesApp, entity: "invoice", date: "date", number: "number" },
	{ app: projectsApp, entity: "project", date: "start_date" },
];
const FIRST = 5;

async function projectsWith(contact: string, signal: AbortSignal): Promise<PlainRow[]> {
	const [ordered, team] = await Promise.all([
		allOf({ entity: "projects.project", filter: [{ field: "client_id", is: "equal", value: contact }] }, signal),
		allOf({ entity: "projects.member", filter: [{ field: "contact_id", is: "equal", value: contact }] }, signal),
	]);
	const there = new Set(ordered.map(({ id }) => id));
	const more = [...new Set(team.map((member) => String(member.project_id)))].filter((id) => !there.has(id));
	const pages = await Promise.all(more.map((id) => records().record("projects.project", id, signal)));
	return [...ordered, ...pages.flatMap((page) => (page === null ? [] : [page.row as PlainRow]))];
}

/** The offers, invoices and projects of a contact, each kind in a part of its own; nothing while there are none. */
export function ContactRelated({ contact }: { contact: ContactListItem }) {
	const { t } = useTranslation("contacts");
	const there = RELATED.filter(({ app }) => isThere(app.name));
	const { data } = useQuery({
		queryKey: ["rows", "related", contact.id, there.map(({ app }) => app.name)],
		queryFn: ({ signal }) =>
			Promise.all(
				there.map(async ({ app, entity, date }) => {
					const rows =
						entity === "project"
							? await projectsWith(contact.id, signal)
							: await allOf(
									{
										entity: `${app.name}.${entity}`,
										filter: [{ field: "client_id", is: "equal", value: contact.id }],
									},
									signal,
								);
					const day = (row: PlainRow) => String(row[date] ?? row.created_at);
					return [app.name, rows.sort((a, b) => day(b).localeCompare(day(a)))] as const;
				}),
			),
	});
	const rows = new Map(data);
	const shown = there.filter(({ app }) => (rows.get(app.name)?.length ?? 0) > 0);
	if (shown.length === 0) return null;
	return (
		<section className="space-y-2">
			<h2 className="font-semibold text-base">{t("related.title")}</h2>
			<Card className="space-y-4" variant="form">
				{shown.map((kind) => (
					<Kind key={kind.app.name} {...kind} rows={rows.get(kind.app.name)!} />
				))}
			</Card>
		</section>
	);
}

function Kind({ app, entity: name, date, number, rows }: (typeof RELATED)[number] & { readonly rows: PlainRow[] }) {
	const { t } = useTranslation("contacts");
	const [all, setAll] = useState(false);
	const entity = app.entities[name]!;
	const { status } = entity.fields;
	return (
		<div>
			<h3 className="font-sans text-muted-foreground text-xs">{entity.plural[language()]}</h3>
			<ul className="divide-y divide-border-soft">
				{(all ? rows : rows.slice(0, FIRST)).map((row) => (
					<li key={row.id}>
						<Link
							className="group/one flex items-baseline gap-x-3 py-1.5 text-sm"
							to={`/mdl/${app.name}/${row.id}`}
						>
							<span className="min-w-0 flex-1 truncate">
								<span className="font-medium group-hover/one:underline">
									{String(row.title || row.display_name || "–")}
								</span>
								{number && row[number] ? (
									<span className="ml-2 text-muted-foreground">{String(row[number])}</span>
								) : null}
							</span>
							{status === undefined ? null : (
								<span className="shrink-0 text-muted-foreground">
									{shownValue("status", status, row, language())}
								</span>
							)}
							<span className="w-20 shrink-0 text-right text-muted-foreground tabular-nums">
								{row[date] ? dateText(String(row[date]), language()) : ""}
							</span>
							{entity.fields.gross === undefined ? null : (
								<span className="w-28 shrink-0 text-right tabular-nums max-sm:hidden">
									{decimal(Number(row.gross ?? 0), 2, language(), "money")} {String(row.currency ?? "EUR")}
								</span>
							)}
						</Link>
					</li>
				))}
			</ul>
			{all || rows.length <= FIRST ? null : (
				<Button
					className="-ml-2 h-7 px-2 font-normal text-muted-foreground text-xs"
					onClick={() => setAll(true)}
					size="sm"
					variant="ghost"
				>
					{t("related.all", { count: rows.length })}
				</Button>
			)}
		</div>
	);
}
