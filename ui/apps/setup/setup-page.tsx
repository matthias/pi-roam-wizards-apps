// Setting an organization up on one page: read the website and documents, check what was found where it stands, take it over,
// and leave the rest to an agent.

import { ArrowRight, Check, ExternalLink, FileText, Globe, Loader2 } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { toast } from "sonner";
import type { PlainRow } from "../../../kit/define.ts";
import { organizationApp } from "../../../plugins/organization/app.ts";
import { setupApp } from "../../../plugins/setup/app.ts";
import { useChatsHere } from "../../platform/ask.tsx";
import { isEditable } from "../../platform/editable.tsx";
import { language, useTranslation } from "../../platform/i18n.ts";
import { usePageConfig } from "../../platform/index.tsx";
import { told, useRows } from "../../platform/lists.ts";
import { LiveText } from "../../platform/live-text.tsx";
import { showsRecord } from "../../platform/point.ts";
import { useQuery } from "../../platform/query.ts";
import { isThere, ONLY, records, rowOf } from "../../platform/records.ts";
import { Link } from "../../platform/router.tsx";
import { Button } from "../../ui-core/components/ui/button.tsx";
import { Card } from "../../ui-core/components/ui/card.tsx";
import { Checkbox } from "../../ui-core/components/ui/checkbox.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../ui-core/components/ui/select.tsx";
import { cn } from "../../ui-core/utils.ts";
import { Wizard } from "../../wizard/wizard.tsx";
import { Section } from "../organization/components/section.tsx";
import { Sources, Start } from "./start.tsx";
import { APP_OF, canTake, type Source, takeOver, undoAll, type Written } from "./take-over.ts";

const APP = "setup";
const PROFILE = organizationApp.entities.profile!.fields;
const GOES_TO = setupApp.entities.source!.fields.goes!;
const GOES_LABEL = GOES_TO.type === "choice" ? GOES_TO.options : {};
const PLACES = [
	["organization", "/mdl/organization"],
	["brand", "/mdl/organization-brand"],
	["contacts", "/mdl/contacts"],
	["knowledge", "/mdl/knowledge"],
] as const;
const appOf = (name: string) => (name === "brand" ? "organization" : name);

const set = (entity: string, id: string, values: Record<string, string | boolean>) =>
	told(records().change([{ entity, id, set: values }]));

export function SetupPage() {
	const { t } = useTranslation(APP);
	usePageConfig({ breadcrumbs: useMemo(() => [{ label: t("title") }], [t]) });
	const { rows: findings } = useRows("finding");
	const { data: state } = useQuery({
		queryKey: [APP, "state"],
		queryFn: async ({ signal }) => (await records().record("state", ONLY, signal))?.row ?? null,
	});
	const { data: sources = [] } = useQuery({
		queryKey: [APP, "sources"],
		queryFn: ({ signal }) => records().look<Source[]>("sources", {}, signal),
	});
	// What Organization has now, beside what was found.
	const { data: profile } = useQuery({
		queryKey: [APP, "profile"],
		enabled: canTake("organization"),
		queryFn: ({ signal }) => rowOf("organization.profile", ONLY, signal),
	});
	const open = findings.filter(({ taken }) => !taken);
	const waiting = sources.filter(({ taken }) => !taken);
	const of = (...targets: string[]) => open.filter(({ target }) => targets.includes(String(target)));
	const isLogo = ({ field }: PlainRow) => field === "logo_url";
	const [profileRows, looks, more] = [
		of("profile").filter((row) => !isLogo(row)),
		[...of("profile").filter(isLogo), ...of("color", "font")],
		of("fact", "link"),
	];
	const finished = Boolean(state?.finished);
	const someTaken = findings.length > open.length || sources.length > waiting.length;
	const writes = isEditable(APP);
	return (
		<fieldset className="contents" disabled={!writes}>
			<div className="w-full max-w-4xl space-y-10 pt-6 pb-24">
				<Start hint={writes ? t("hint") : t("readOnly")} title={t("heading")}>
					<Sources website={String(state?.website ?? "")} />
				</Start>
				<Missing findings={open} sources={waiting} />
				{profileRows.length > 0 ? (
					<Section bare hint={t("organizationHint")} title={t("organization")}>
						<Rows>
							{profileRows.map((row) => (
								<ProfileRow key={row.id} now={profile?.[String(row.field)]} row={row} />
							))}
						</Rows>
					</Section>
				) : null}
				{looks.length > 0 ? (
					<Section bare hint={t("brandHint")} title={t("brand")}>
						<div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
							{looks.map((row) => (
								<Look hasLogo={Boolean(profile?.logo_url)} key={row.id} row={row} />
							))}
						</div>
					</Section>
				) : null}
				{more.length > 0 ? (
					<Section bare hint={t("moreHint")} title={t("more")}>
						<Rows>
							{more.map((row) => (
								<Row key={row.id} label={String(row.label)} row={row}>
									<Value row={row} />
								</Row>
							))}
						</Rows>
					</Section>
				) : null}
				{waiting.length > 0 ? (
					<Section bare hint={t("sourcesHint")} title={t("sources")}>
						<Rows>
							{waiting.map((source) => (
								<SourceRow key={source.id} source={source} />
							))}
						</Rows>
					</Section>
				) : null}
				{someTaken ? <Done /> : null}
				{someTaken || waiting.length > 0 ? <Agent /> : null}
			</div>
			{writes ? <Bar findings={open} finished={finished} someTaken={someTaken} sources={waiting} /> : null}
		</fieldset>
	);
}

const Rows = ({ children }: { readonly children: ReactNode }) => (
	<div className="ui-card-elevated divide-y divide-border-soft">{children}</div>
);

/** Says which apps the place lacks for what was found. */
function Missing({
	findings,
	sources,
}: {
	readonly findings: readonly PlainRow[];
	readonly sources: readonly Source[];
}) {
	const { t } = useTranslation(APP);
	const wanted = new Set([
		...(findings.length > 0 ? ["organization"] : []),
		...sources.flatMap(({ goes }) => APP_OF[goes ?? ""] ?? []),
	]);
	const missing = [...wanted].filter((app) => !isThere(app));
	return missing.length === 0 ? null : (
		<p className="text-muted-foreground text-sm">
			{t("missing", { apps: missing.map((app) => t(`apps.${app}`)).join(", ") })}
		</p>
	);
}

function Chosen({ row, label }: { readonly row: PlainRow; readonly label: string }) {
	const { t } = useTranslation(APP);
	return (
		<Checkbox
			aria-label={t("take", { label })}
			checked={Boolean(row.chosen)}
			disabled={!isEditable(APP)}
			onCheckedChange={(checked) => void set("finding", row.id, { chosen: checked === true })}
		/>
	);
}

function Row({
	row,
	label,
	children,
}: {
	readonly row: PlainRow;
	readonly label: string;
	readonly children: ReactNode;
}) {
	return (
		<div className="flex items-start gap-3 px-4 py-2" {...showsRecord("finding", row.id)}>
			<span className="flex h-8 items-center">
				<Chosen label={label} row={row} />
			</span>
			<span className="flex min-h-8 w-36 shrink-0 items-center text-muted-foreground text-sm max-sm:w-24">
				{label}
			</span>
			<div className={cn("min-w-0 flex-1", !row.chosen && "opacity-60")}>{children}</div>
		</div>
	);
}

const Value = ({ row, label = String(row.label), long = false }: { row: PlainRow; label?: string; long?: boolean }) => (
	<LiveText
		className="text-sm"
		entity="finding"
		field="value"
		id={row.id}
		label={label}
		long={long}
		value={String(row.value ?? "")}
	/>
);

function ProfileRow({ row, now }: { readonly row: PlainRow; readonly now: PlainRow[string] | undefined }) {
	const { t } = useTranslation(APP);
	const field = PROFILE[String(row.field)];
	const label = field?.label[language()] ?? String(row.label);
	const options = field?.type === "choice" ? field.options : undefined;
	const shown = (value: unknown) => options?.[String(value)]?.[language()] ?? String(value);
	return (
		<Row label={label} row={row}>
			{options === undefined ? (
				<Value label={label} long={row.field === "about"} row={row} />
			) : (
				<Select
					onValueChange={(value) => void set("finding", row.id, { value: String(value) })}
					value={String(row.value)}
				>
					<SelectTrigger aria-label={label} className="h-8 text-sm">
						<SelectValue>{shown(row.value)}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{Object.keys(options).map((one) => (
							<SelectItem key={one} value={one}>
								{shown(one)}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			)}
			{now && now !== row.value ? (
				<p className="line-clamp-2 px-2 text-muted-foreground text-xs">{t("now", { value: shown(now) })}</p>
			) : null}
		</Row>
	);
}

/** A logo, a colour or a font as it looks. */
function Look({ row, hasLogo }: { readonly row: PlainRow; readonly hasLogo: boolean }) {
	const { t } = useTranslation(APP);
	const isLogo = row.target === "profile";
	const label = isLogo ? "Logo" : String(row.label);
	const value = String(row.value ?? "");
	return (
		<div
			className={cn("ui-card-elevated relative overflow-hidden", !row.chosen && "opacity-60")}
			{...showsRecord("finding", row.id)}
		>
			<div
				className="grid h-20 place-items-center border-border-soft border-b bg-muted/50 p-3"
				style={row.target === "color" ? { background: value } : undefined}
			>
				{isLogo ? <img alt="Logo" className="max-h-14 max-w-full object-contain" src={value} /> : null}
				{row.target === "font" ? (
					<span className="truncate text-2xl" style={{ fontFamily: `"${value.replaceAll('"', "")}"` }}>
						Aa
					</span>
				) : null}
			</div>
			<div className="p-2">
				{isLogo ? (
					<p className="px-2 py-1 font-medium text-sm">Logo</p>
				) : (
					<LiveText
						className="font-medium text-sm"
						entity="finding"
						field="label"
						fits={(text) => text.trim() !== ""}
						id={row.id}
						label={label}
						value={label}
					/>
				)}
				{isLogo ? (
					<p className="px-2 text-muted-foreground text-xs">{hasLogo ? t("nowLogo") : null}</p>
				) : (
					<LiveText
						className={cn("text-muted-foreground text-xs", row.target === "color" && "font-mono")}
						entity="finding"
						field="value"
						fits={(text) => row.target !== "color" || /^#[0-9a-f]{6}$/i.test(text)}
						id={row.id}
						label={label}
						value={value}
					/>
				)}
			</div>
			<span className="absolute top-2 left-2 grid size-6 place-items-center rounded-md bg-card shadow-xs">
				<Chosen label={label} row={row} />
			</span>
		</div>
	);
}

const GOES = ["knowledge", "contacts", "brand", "none"] as const;

function SourceRow({ source }: { readonly source: Source }) {
	const { t } = useTranslation(APP);
	const { id, title, kind, url, letters, begins } = source;
	const goes = source.goes ?? "none";
	// A table's only way into Contacts is its text, a page of the website has no file for the brand.
	const possible = GOES.filter(
		(one) => one === goes || !((one === "brand" && kind === "page") || (one === "contacts" && letters === 0)),
	);
	const fieldOf = (one: string) => GOES_LABEL[one]?.[language()] ?? one;
	const Icon = kind === "page" ? Globe : FileText;
	return (
		<div className="flex items-start gap-3 px-4 py-2" {...showsRecord("source", id)}>
			<span className="flex h-8 items-center">
				<Icon className="size-4 text-muted-foreground" />
			</span>
			<div className={cn("min-w-0 flex-1", goes === "none" && "opacity-60")}>
				<LiveText
					className="font-medium text-sm"
					entity="source"
					field="title"
					fits={(text) => text.trim() !== ""}
					id={id}
					label={title}
					value={title}
				/>
				<p className="flex min-w-0 items-center gap-2 px-2 text-muted-foreground text-xs">
					<span className="shrink-0">
						{letters === 0 ? t("noText") : t("letters", { letters: letters.toLocaleString(language()) })}
					</span>
					<span className="truncate">{begins.replace(/[#*|_]+/g, " ").replace(/\s+/g, " ")}</span>
				</p>
			</div>
			{url === null ? null : (
				<a
					aria-label={t("openPage")}
					className="flex h-8 items-center text-muted-foreground hover:text-foreground"
					href={url}
					rel="noreferrer"
					target="_blank"
					title={url}
				>
					<ExternalLink className="size-3.5" />
				</a>
			)}
			<Select onValueChange={(value) => void set("source", id, { goes: String(value) })} value={goes}>
				<SelectTrigger aria-label={t("goes", { title })} className="h-8 w-40 shrink-0 text-sm max-sm:w-32">
					<SelectValue>{fieldOf(goes)}</SelectValue>
				</SelectTrigger>
				<SelectContent>
					{possible.map((one) => (
						<SelectItem key={one} value={one}>
							{fieldOf(one)}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}

/** Where things are now. */
function Done() {
	const { t } = useTranslation(APP);
	return (
		<Section bare hint={t("doneHint")} title={t("done")}>
			<div className="flex flex-wrap gap-2">
				{PLACES.filter(([name]) => isThere(appOf(name))).map(([name, to]) => (
					<Button asChild key={name} size="sm" variant="outline">
						<Link to={to}>
							{t(`apps.${name}`)}
							<ArrowRight className="size-3.5" />
						</Link>
					</Button>
				))}
			</div>
		</Section>
	);
}

function Agent() {
	const { t } = useTranslation(APP);
	const { t: common } = useTranslation("common");
	const chats = useChatsHere();
	const [starting, setStarting] = useState(false);
	const start = chats?.start;
	if (chats === undefined || start === undefined) return null;
	const { addModel } = chats;
	return (
		<Card className="flex-row items-center justify-between gap-4 p-5" variant="form">
			<Wizard className="shrink-0" kind="drop" size={64} />
			<div className="min-w-0 flex-1">
				<h3 className="font-semibold">{t("agent")}</h3>
				<p className="text-muted-foreground text-sm">{t("agentHint")}</p>
				{addModel === undefined ? null : <p className="mt-1 text-sm">{common("ask.noModel")}</p>}
			</div>
			<Button
				className="shrink-0"
				disabled={starting}
				onClick={async () => {
					if (addModel !== undefined) return addModel();
					setStarting(true);
					await told(
						(async () => {
							const chat = await start(t("agentChat"));
							await chats.send(chat, { at: [], text: t("agentText") }, crypto.randomUUID());
							chats.open(chat);
						})(),
					);
					setStarting(false);
				}}
				variant="outline"
			>
				{addModel === undefined ? t("agentStart") : common("ask.addModel")}
			</Button>
		</Card>
	);
}

function Bar({
	findings,
	sources,
	finished,
	someTaken,
}: {
	readonly findings: readonly PlainRow[];
	readonly sources: readonly Source[];
	readonly finished: boolean;
	readonly someTaken: boolean;
}) {
	const { t } = useTranslation(APP);
	const [taking, setTaking] = useState(false);
	const decided = canTake("organization") ? findings : [];
	const going = sources.filter(({ goes }) => goes !== null && canTake(APP_OF[goes]));
	const count = decided.filter(({ chosen }) => chosen).length + going.length;
	const nothingLeft = findings.length + sources.length === 0;
	if (finished && count === 0) return null;
	const take = async () => {
		setTaking(true);
		const written: Written[] = [];
		await told(takeOver(decided, going, written));
		setTaking(false);
		if (written.length > 0)
			toast.success(t("taken"), {
				action: { label: t("undo"), onClick: () => void told(undoAll(written)) },
				duration: 15_000,
			});
	};
	return (
		<div className="sticky bottom-0 z-20 mt-auto flex w-full max-w-4xl items-center justify-end gap-2 border-border-soft border-t bg-ground py-3">
			{finished ? null : (
				<Button disabled={taking} onClick={() => void set("state", ONLY, { finished: true })} variant="ghost">
					{someTaken ? t("finish") : t("later")}
				</Button>
			)}
			{nothingLeft ? null : (
				<Button disabled={taking || count === 0} onClick={() => void take()}>
					{taking ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
					{taking ? t("taking") : count === 0 ? t("nothing") : t("takeOver", { count })}
				</Button>
			)}
		</div>
	);
}
