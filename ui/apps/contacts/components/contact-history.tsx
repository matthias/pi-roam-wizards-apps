import { ArrowDownLeft, ArrowUpRight, Bot, CalendarDays, FileText, Mail, MessageSquare, Phone } from "lucide-react";
import { useState } from "react";
import type { KINDS } from "../../../../logic/contact-log.ts";
import { isEditable } from "../../../platform/editable.tsx";
import { locale, useTranslation } from "../../../platform/i18n.ts";
import { told } from "../../../platform/lists.ts";
import { keepPreviousData, useQuery, useQueryClient } from "../../../platform/query.ts";
import { records } from "../../../platform/records.ts";
import { RemoveButton } from "../../../platform/remove-button.tsx";
import { Link } from "../../../platform/router.tsx";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "../../../ui-core/components/ui/alert-dialog.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Card } from "../../../ui-core/components/ui/card.tsx";
import type { ContactListItem } from "../src/schema/types.ts";

type Shown = {
	readonly id: string;
	readonly at: string;
	readonly about: readonly { readonly id: string; readonly name: string }[];
	readonly kind: string;
	readonly direction: "in" | "out" | null;
	readonly title: string;
	readonly summary: string | null;
	readonly link: string | null;
	readonly source: string | null;
	readonly open: boolean;
	readonly who: string;
};
type Part = { readonly entries: readonly Shown[]; readonly more: string | null };

const ICONS: Readonly<Record<string, typeof Mail>> = {
	email: Mail,
	call: Phone,
	message: MessageSquare,
	meeting: CalendarDays,
	agent: Bot,
	file: FileText,
} satisfies Record<(typeof KINDS)[number], typeof Mail>;

/** What happened with a contact, as other plugins and agents wrote it, the newest first. */
export function ContactHistory({ contact }: { contact: ContactListItem }) {
	const { t } = useTranslation("contacts");
	const client = useQueryClient();
	const [parts, setParts] = useState(1);
	const [leaving, setLeaving] = useState<Shown>();
	const { data } = useQuery({
		queryKey: ["history", contact.id, parts],
		placeholderData: keepPreviousData,
		queryFn: async ({ signal }) => {
			const entries: Shown[] = [];
			let more: string | null = null;
			for (let nr = 0; nr < parts && (nr === 0 || more !== null); nr++) {
				const part: Part = await records().look<Part>(
					"history",
					{ id: contact.id, ...(more === null ? {} : { before: more }) },
					signal,
				);
				entries.push(...part.entries);
				more = part.more;
			}
			return { entries, more };
		},
	});
	const writes = isEditable("contacts");
	if (data === undefined || (!writes && data.entries.length === 0)) return null;
	const forget = async (entry: Shown) => {
		setLeaving(undefined);
		await told(records().act("forget", undefined, { entry: entry.id }));
		await client.invalidateQueries({ queryKey: ["history"] });
	};
	return (
		<section className="space-y-2">
			<h2 className="font-semibold text-base">{t("history.title")}</h2>
			<Card variant="form">
				{data.entries.length === 0 ? (
					<p className="text-muted-foreground text-sm">{t("history.none")}</p>
				) : (
					<ul className="divide-y divide-border-soft">
						{data.entries.map((entry) => (
							<Line
								contact={contact.id}
								entry={entry}
								key={entry.id}
								onRemove={writes ? () => setLeaving(entry) : undefined}
							/>
						))}
					</ul>
				)}
				{data.more === null ? null : (
					<Button
						className="-ml-2 h-7 px-2 font-normal text-muted-foreground text-xs"
						onClick={() => setParts(parts + 1)}
						size="sm"
						variant="ghost"
					>
						{t("history.more")}
					</Button>
				)}
			</Card>
			<AlertDialog onOpenChange={(open) => !open && setLeaving(undefined)} open={leaving !== undefined}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{t("history.delete")}</AlertDialogTitle>
						<AlertDialogDescription>{t("history.deleteAbout", { title: leaving?.title })}</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
						<AlertDialogAction
							className="bg-destructive text-white hover:bg-destructive/90 hover:text-white"
							onClick={() => leaving && void forget(leaving)}
						>
							{t("delete")}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</section>
	);
}

function Line({ contact, entry, onRemove }: { contact: string; entry: Shown; onRemove: (() => void) | undefined }) {
	const { t } = useTranslation("contacts");
	const Icon = ICONS[entry.kind] ?? MessageSquare;
	const Way = entry.direction === "in" ? ArrowDownLeft : ArrowUpRight;
	const kind = entry.kind in ICONS ? t(`history.kind.${entry.kind}`) : entry.kind;
	const others = entry.about.filter(({ id }) => id !== contact);
	return (
		<li className="group/one flex gap-x-3 py-2.5 first:pt-0" data-entry={entry.id}>
			<span className="flex h-5 items-center text-muted-foreground" title={kind}>
				<Icon aria-label={kind} className="size-4" role="img" />
			</span>
			<div className="min-w-0 flex-1 space-y-0.5">
				<p className="flex flex-wrap items-baseline gap-x-2 text-sm">
					{entry.link === null ? (
						<span className="min-w-0 break-words font-medium">{entry.title}</span>
					) : (
						<a
							className="min-w-0 break-words font-medium hover:underline"
							href={entry.link}
							rel="noopener noreferrer"
							target="_blank"
							title={t("history.original")}
						>
							{entry.title}
						</a>
					)}
					{entry.open ? (
						<span className="rounded-full border border-primary/40 px-2 text-primary text-xs">
							{t("history.open")}
						</span>
					) : null}
				</p>
				{entry.summary === null ? null : (
					<p className="whitespace-pre-line break-words text-muted-foreground text-sm">{entry.summary}</p>
				)}
				<p className="flex flex-wrap items-center gap-x-1.5 text-muted-foreground text-xs">
					{entry.direction === null ? null : (
						<Way aria-label={t(`history.${entry.direction}`)} className="size-3.5" role="img" />
					)}
					<time dateTime={entry.at}>
						{new Date(entry.at).toLocaleString(locale(), { dateStyle: "medium", timeStyle: "short" })}
					</time>
					{others.map(({ id, name }) => (
						<span key={id}>
							{"· "}
							<Link className="hover:text-foreground hover:underline" to={`/mdl/contacts/${id}`}>
								{name}
							</Link>
						</span>
					))}
					<span>· {entry.source ?? entry.who}</span>
				</p>
			</div>
			{onRemove === undefined ? null : <RemoveButton onClick={onRemove} />}
		</li>
	);
}
