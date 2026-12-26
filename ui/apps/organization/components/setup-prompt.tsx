// What the organization still lacks, on top of its pages: a large start while a page is empty, one line while something is
// missing, nothing after that.

import { ArrowRight } from "lucide-react";
import type { PlainRow } from "../../../../kit/define.ts";
import { useChatsHere } from "../../../platform/ask.tsx";
import { isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { told, useRows } from "../../../platform/lists.ts";
import { Link, useNavigate } from "../../../platform/router.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Sources, Start, Website } from "../../setup/start.tsx";
import type { OrganizationProfileSettings } from "../api.ts";
import { useOrganizationProfileSettingsQuery } from "../queries.ts";

const SETUP = "/mdl/setup";
const PAGES = { info: "/mdl/organization-profile", brand: "/mdl/organization-brand" } as const;
type Tab = "overview" | keyof typeof PAGES;
type Part = { readonly name: string; readonly tab: keyof typeof PAGES; readonly there: boolean };

/** What an organization needs before its documents and its agents are of use. */
function useParts(profile: OrganizationProfileSettings | undefined): readonly Part[] | undefined {
	const colors = useRows("color");
	const fonts = useRows("font");
	const voice = useRows("voice");
	if (profile === undefined || colors.isLoading || fonts.isLoading || voice.isLoading) return undefined;
	const has = (rows: readonly PlainRow[]) => rows.length > 0;
	return [
		{ name: "about", tab: "info", there: Boolean(profile.about) },
		{ name: "address", tab: "info", there: Boolean(profile.address_street && profile.address_city) },
		{ name: "contact", tab: "info", there: Boolean(profile.email || profile.phone) },
		{ name: "tax", tab: "info", there: Boolean(profile.vat_id || profile.tax_number) },
		{ name: "bank", tab: "info", there: Boolean(profile.bank_iban) },
		{ name: "logo", tab: "brand", there: Boolean(profile.logo_url) },
		{ name: "colors", tab: "brand", there: has(colors.rows) },
		{ name: "fonts", tab: "brand", there: has(fonts.rows) },
		{ name: "voice", tab: "brand", there: has(voice.rows) },
	];
}

export function SetupPrompt({ tab }: { readonly tab: Tab }) {
	const { data: profile } = useOrganizationProfileSettingsQuery();
	const parts = useParts(profile);
	if (profile === undefined || parts === undefined || !isEditable("organization")) return null;
	const open = parts.filter(({ there }) => !there);
	const isEmpty = parts.every((part) => (tab !== "overview" && part.tab !== tab) || !part.there);
	const website = profile.website ?? "";
	if (isEditable("setup")) return <WithSetup isEmpty={isEmpty} open={open} tab={tab} website={website} />;
	return isEmpty ? <WithAgent tab={tab} website={website} /> : null;
}

const titleOf = (tab: Tab) => (tab === "brand" ? "setup.titleBrand" : "setup.title");

/** Setup is in the same place: it reads, and shows what it found. */
function WithSetup({
	tab,
	website,
	open,
	isEmpty,
}: {
	readonly tab: Tab;
	readonly website: string;
	readonly open: readonly Part[];
	readonly isEmpty: boolean;
}) {
	const { t } = useTranslation("organization");
	const navigate = useNavigate();
	const { rows: findings, isLoading } = useRows("setup.finding", [{ field: "taken", is: "equal", value: false }]);
	const states = useRows("setup.state");
	const [state] = states.rows;
	if (states.isLoading || isLoading) return null;
	const waiting = findings.length;
	if (isEmpty)
		return (
			<Start hint={t("setup.hint")} title={t(titleOf(tab))}>
				{waiting > 0 ? (
					<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-soft bg-background p-4">
						<p className="font-medium">{t("setup.waiting", { count: waiting })}</p>
						<Button asChild>
							<Link to={SETUP}>
								{t("setup.check")}
								<ArrowRight className="size-4" />
							</Link>
						</Button>
					</div>
				) : (
					<Sources onRead={() => navigate(SETUP)} website={String(state?.website || website)} />
				)}
			</Start>
		);
	if (open.length === 0 || (state?.finished && waiting === 0)) return null;
	return (
		<section className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-primary/30 bg-tinted px-4 py-2.5 text-sm">
			<p className="font-medium">{waiting > 0 ? t("setup.waiting", { count: waiting }) : t("setup.open")}</p>
			<p className="flex min-w-0 flex-1 flex-wrap gap-1.5 max-sm:order-last max-sm:basis-full">
				{waiting > 0
					? null
					: open.map((part) => (
							<Link
								className="rounded-full border border-border-soft bg-background px-2.5 py-0.5 text-muted-foreground transition-colors hover:text-foreground"
								key={part.name}
								to={PAGES[part.tab]}
							>
								{t(`setup.parts.${part.name}`)}
							</Link>
						))}
			</p>
			<Link className="ml-auto inline-flex items-center gap-1 font-medium hover:underline" to={SETUP}>
				{waiting > 0 ? t("setup.check") : t("setup.go")}
				<ArrowRight className="size-4" />
			</Link>
		</section>
	);
}

/** Without Setup, an agent reads the website. */
function WithAgent({ tab, website }: { readonly tab: Tab; readonly website: string }) {
	const { t } = useTranslation("organization");
	const chats = useChatsHere();
	const start = chats?.start;
	if (chats === undefined || start === undefined) return null;
	return (
		<Start hint={t("setup.hintAgent")} title={t(titleOf(tab))}>
			<Website
				onAddress={(address) =>
					told(
						(async () => {
							const chat = await start(t("setup.chat"));
							await chats.send(chat, { at: [], text: t("setup.ask", { address }) }, crypto.randomUUID());
							chats.open(chat);
						})(),
					)
				}
				website={website}
			/>
		</Start>
	);
}
