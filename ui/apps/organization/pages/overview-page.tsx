// The organization at a glance: a card for each of its parts, with a few of the things it holds and how far it is filled.

import { ChevronRight, File, FileText, Table2 } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { useRows } from "../../../platform/lists.ts";
import { useQuery } from "../../../platform/query.ts";
import { recordsOf } from "../../../platform/records.ts";
import { Link } from "../../../platform/router.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { Scene, type SceneName } from "../../../wizard/scenes.tsx";
import type { Item } from "../../knowledge/data.ts";
import { Preview } from "../brand/files.tsx";
import { OrganizationPage } from "../components/organization-tabs.tsx";
import { Section } from "../components/section.tsx";
import { useOrganizationProfileSettingsQuery } from "../queries.ts";

export function OverviewPage() {
	const { t } = useTranslation("organization");
	return (
		<OrganizationPage tab="overview">
			<Section bare hint={t("overview.hint")} title={t("overview.title")}>
				<div className="grid gap-4 @3xl/wizards:grid-cols-2">
					<Info />
					<Brand />
					<Pricing />
					<Data />
					{recordsOf("knowledge") === undefined ? null : <Knowledge />}
				</div>
			</Section>
		</OrganizationPage>
	);
}

function Part({
	name,
	title,
	to,
	holds,
	children,
}: {
	readonly name: SceneName;
	readonly title: string;
	readonly to: string;
	/** What is in it, counted; none of it: it is empty. Undefined while that is read. */
	readonly holds: readonly string[] | undefined;
	readonly children?: ReactNode;
}) {
	const { t } = useTranslation("organization");
	const isFilled = holds !== undefined && holds.length > 0;
	return (
		<Link
			className="ui-card-elevated group flex min-w-0 flex-col overflow-hidden transition hover:-translate-y-0.5 hover:border-input motion-reduce:transition-none motion-reduce:hover:translate-y-0"
			data-part={name}
			to={to}
		>
			<Scene name={name} />
			<span className="flex min-w-0 flex-1 flex-col gap-2 p-4">
				<span className="flex items-center gap-2">
					<span className="min-w-0 flex-1 truncate font-heading font-semibold text-lg tracking-tight">
						{title}
					</span>
					<ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
				</span>
				<span className="text-muted-foreground text-sm leading-relaxed">{t(`overview.about.${name}`)}</span>
				{isFilled && children ? (
					<span className="block space-y-1 rounded-lg bg-muted/60 p-3 text-sm">{children}</span>
				) : null}
				{holds === undefined ? null : (
					<span
						className={cn(
							"mt-auto inline-flex items-center gap-1.5 self-start rounded-full px-2.5 py-0.5 font-medium text-xs",
							isFilled ? "bg-moss/15 text-moss" : "bg-muted text-muted-foreground",
						)}
					>
						{isFilled ? <span className="size-1.5 rounded-full bg-current" /> : null}
						{isFilled ? holds.join(" · ") : t("overview.empty")}
					</span>
				)}
			</span>
		</Link>
	);
}

const Line = ({ label, children }: { readonly label?: ReactNode; readonly children: ReactNode }) => (
	<span className="flex min-w-0 items-center gap-2">
		{label === undefined ? null : <span className="shrink-0 text-muted-foreground">{label}</span>}
		<span className="min-w-0 truncate">{children}</span>
	</span>
);

function Info() {
	const { t } = useTranslation("organization");
	const { data: profile } = useOrganizationProfileSettingsQuery();
	const { rows: facts, isLoading } = useRows("fact");
	const address = [profile?.address_street, [profile?.address_zip, profile?.address_city].filter(Boolean).join(" ")]
		.filter(Boolean)
		.join(", ");
	const isThere = Boolean(profile?.name || profile?.about || address);
	return (
		<Part
			holds={
				profile === undefined || isLoading
					? undefined
					: facts.length > 0
						? [t("overview.facts", { count: facts.length })]
						: isThere
							? [t("overview.filled")]
							: []
			}
			name="info"
			title={t("tabs.info")}
			to="/mdl/organization-profile"
		>
			{profile?.name ? <span className="block truncate font-medium">{profile.name}</span> : null}
			{address ? <Line label={t("reach.address")}>{address}</Line> : null}
			{facts
				.filter((fact) => fact.value)
				.slice(0, 2)
				.map((fact) => (
					<Line key={fact.id} label={String(fact.label)}>
						{String(fact.value)}
					</Line>
				))}
		</Part>
	);
}

const TILE =
	"grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-border-soft bg-white p-1.5";

function Brand() {
	const { t } = useTranslation("organization");
	const { data: profile } = useOrganizationProfileSettingsQuery();
	const logos = useRows("logo");
	const colors = useRows("color");
	const count = logos.rows.length + (profile?.logo_url ? 1 : 0);
	return (
		<Part
			holds={
				profile === undefined || logos.isLoading || colors.isLoading
					? undefined
					: [
							...(count > 0 ? [t("overview.logos", { count })] : []),
							...(colors.rows.length > 0 ? [t("overview.colors", { count: colors.rows.length })] : []),
						]
			}
			name="brand"
			title={t("tabs.brand")}
			to="/mdl/organization-brand"
		>
			{profile?.tag_line ? <Line>{profile.tag_line}</Line> : null}
			<span className="flex items-center gap-3">
				{profile?.logo_url ? (
					<span className={TILE}>
						<img alt="" className="max-h-full object-contain" src={profile.logo_url} />
					</span>
				) : null}
				{logos.rows.slice(0, 2).map((row) => (
					<span className={TILE} key={row.id}>
						<Preview entity="logo" row={row} />
					</span>
				))}
				<span className="flex flex-wrap gap-1">
					{colors.rows.slice(0, 8).map((color) => (
						<span
							className="size-5 rounded-full border border-border-soft"
							key={color.id}
							style={{ background: String(color.value ?? "transparent") }}
							title={`${color.name} ${color.value ?? ""}`}
						/>
					))}
				</span>
			</span>
		</Part>
	);
}

function Pricing() {
	const { t, i18n } = useTranslation("organization");
	const work = useRows("discipline");
	const taxes = useRows("tax_rate");
	const pricing = useRows("commercial");
	const money = (value: unknown) =>
		`${Number(value).toLocaleString(i18n.language, { maximumFractionDigits: 2 })} ${pricing.rows[0]?.currency_symbol ?? "€"}`;
	return (
		<Part
			holds={
				work.isLoading || taxes.isLoading
					? undefined
					: [
							...(work.rows.length > 0 ? [t("overview.disciplines", { count: work.rows.length })] : []),
							...(taxes.rows.length > 0 ? [t("overview.taxes", { count: taxes.rows.length })] : []),
						]
			}
			name="pricing"
			title={t("tabs.pricing")}
			to="/mdl/commercial-settings"
		>
			{work.rows.length > 0
				? work.rows
						.slice(0, 3)
						.map((row) => (
							<Line key={row.id}>
								{[row.name, row.rate ? money(row.rate) : undefined].filter(Boolean).join(" · ")}
							</Line>
						))
				: taxes.rows.slice(0, 3).map((row) => <Line key={row.id}>{String(row.label)}</Line>)}
		</Part>
	);
}

function Data() {
	const { t } = useTranslation("organization");
	const { rows, isLoading } = useRows("table");
	return (
		<Part
			holds={isLoading ? undefined : rows.length > 0 ? [t("overview.tables", { count: rows.length })] : []}
			name="data"
			title={t("tabs.data")}
			to="/mdl/organization-data"
		>
			{rows.slice(0, 3).map((row) => (
				<Line key={row.id} label={<Table2 className="size-3.5" />}>
					{String(row.title)}
				</Line>
			))}
		</Part>
	);
}

/** The pages of Knowledge, where that app is in the same place. */
function Knowledge() {
	const { t } = useTranslation("organization");
	const { data } = useQuery({
		queryKey: ["knowledge", "contents"],
		queryFn: ({ signal }) => recordsOf("knowledge")!.look<Item[]>("contents", {}, signal),
	});
	return (
		<Part
			holds={data === undefined ? undefined : data.length > 0 ? [t("overview.entries", { count: data.length })] : []}
			name="knowledge"
			title={t("overview.knowledge")}
			to="/mdl/knowledge"
		>
			{data?.slice(0, 3).map((item) => {
				const Icon = item.kind === "table" ? Table2 : item.begins === null ? File : FileText;
				return (
					<Line key={item.id} label={<Icon className="size-3.5" />}>
						{item.title}
					</Line>
				);
			})}
		</Part>
	);
}
