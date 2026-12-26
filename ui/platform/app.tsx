// One app's pages inside a Pi Roam view: their title row, their addresses, their cache, which reads again whenever
// anyone changes a record.

import type { TitleRow as WindowRow } from "@earendil-works/pi-roam/v1/web/chrome";
import { Ellipsis, History, Settings, Share2 } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Toaster } from "sonner";
import type { App } from "../../kit/define.ts";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "../ui-core/components/ui/dropdown-menu.tsx";
import { TooltipProvider } from "../ui-core/components/ui/tooltip.tsx";
import { cn } from "../ui-core/utils.ts";
import { AskButton, type Chats, ChatsProvider, useAsk } from "./ask.tsx";
import { useBand } from "./band.tsx";
import { Changes, TITLE_ICON, useAgentChanges } from "./changes.tsx";
import { loadFonts } from "./fonts.ts";
import { followLanguage, useTranslation } from "./i18n.ts";
import { type PageTab, usePage } from "./index.tsx";
import { QueryClient, QueryClientProvider } from "./query.ts";
import { records } from "./records.ts";
import { AddressRouter, type AddressRouterProps, Link, SearchInAddress, useLocation, useNavigate } from "./router.tsx";
import { type Place, useTopRow } from "./top-row.ts";
import "../generated/wizards.css";

export type WizardsAppProps = {
	readonly app: App;
	readonly chats: Chats;
	/** Another one with every change of the records, of the apps that can be reached and of who looks. */
	readonly revision: string;
	/** Where in the app the person is. */
	readonly address: string;
	readonly go: AddressRouterProps["go"];
	readonly settings?: string;
	/** Opens the record on the page by itself, where it is shared. */
	readonly share?: () => void;
	/** The window's top row, where Pi Roam shares it. */
	readonly row: WindowRow | null;
	readonly children: ReactNode;
};

export function WizardsApp({ app, chats, revision, address, go, settings, share, row, children }: WizardsAppProps) {
	const [client] = useState(
		() =>
			new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } }),
	);
	useEffect(followLanguage, []);
	useEffect(followScheme, []);
	useEffect(loadFonts, []);
	const read = useRef(revision);
	useEffect(() => {
		if (read.current === revision) return;
		read.current = revision;
		// Cancelled first: a query's first read isn't started again while it runs, and would bring the older records.
		void client.cancelQueries().then(() => client.invalidateQueries());
	}, [client, revision]);
	useAgentChanges(app, revision);
	const [page, setPage] = useState<HTMLElement | null>(null);
	const top = useTopRow(row, page);
	const { panel, onPointerDownCapture, onContextMenu, askHere } = useAsk(app, chats);
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: what the right click opens is also behind the Ask button
		<div
			className="wizards-ui wizards-app"
			onContextMenu={onContextMenu}
			onPointerDownCapture={onPointerDownCapture}
			ref={setPage}
		>
			<QueryClientProvider client={client}>
				<AddressRouter address={address} go={go}>
					<SearchInAddress>
						<TooltipProvider>
							<TitleRow app={app} ask={askHere} settings={settings} share={share} top={top} />
							<div className="wizards-page">
								<ChatsProvider value={chats}>{children}</ChatsProvider>
							</div>
							{panel}
							<Toaster className="wizards-ui wizards-portal" position="bottom-right" />
						</TooltipProvider>
					</SearchInAddress>
				</AddressRouter>
			</QueryClientProvider>
		</div>
	);
}

function TitleRow({
	app,
	ask,
	settings,
	share,
	top,
}: Pick<WizardsAppProps, "app" | "settings"> & {
	readonly share: (() => void) | undefined;
	readonly ask: ((button: Element) => void) | undefined;
	readonly top: Place | undefined;
}) {
	const { actions, breadcrumbs = [], count, more, status, tabs } = usePage();
	const band = useBand();
	const { i18n } = useTranslation("common");
	// The page's head says the title itself while it is in sight.
	const crumbs = band?.away === false && breadcrumbs.length > 1 ? breadcrumbs.slice(0, -1) : breadcrumbs;
	return (
		<header className="wizards-bar shrink-0" data-away={band?.away ? "" : undefined} data-top={top && ""} style={top}>
			<div
				className={cn(
					"flex items-center justify-between gap-x-6",
					top === undefined ? "min-h-14 flex-wrap" : "h-full",
					top === undefined && tabs !== undefined && "border-border-soft border-b",
				)}
			>
				<nav className="flex min-w-0 items-center gap-2 text-sm">
					{crumbs.map(({ label, to }, at) =>
						at < breadcrumbs.length - 1 ? (
							<span className="flex min-w-0 items-center gap-2 text-muted-foreground" key={`${to}:${label}`}>
								{to === undefined ? (
									<span className="truncate">{label}</span>
								) : (
									<Link className="truncate hover:text-foreground" to={to}>
										{label}
									</Link>
								)}
								{at < crumbs.length - 1 && <span className="shrink-0 opacity-60">/</span>}
							</span>
						) : (
							<h1
								className={cn(
									"truncate",
									at === 0
										? "font-heading font-semibold text-xl tracking-tight"
										: "font-medium font-sans text-foreground",
								)}
								key={`${to}:${label}`}
							>
								{label}
							</h1>
						),
					)}
					{count === undefined ? null : (
						<span className="ml-1 text-muted-foreground tabular-nums">{count.toLocaleString(i18n.language)}</span>
					)}
					{band?.away && band.status}
				</nav>
				{tabs === undefined ? null : <Tabs below={top === undefined} tabs={tabs} />}
				<div className="ml-auto flex shrink-0 items-center gap-1">
					{status}
					{ask && <AskButton onAsk={ask} />}
					<More app={app} settings={breadcrumbs.length < 2 ? settings : undefined} share={share}>
						{more}
					</More>
					{actions && <div className="ml-1 flex items-center gap-2">{actions}</div>}
				</div>
			</div>
		</header>
	);
}

/** What is needed now and then, behind one button. */
function More({
	app,
	settings,
	share,
	children,
}: {
	readonly app: App;
	readonly settings: string | undefined;
	readonly share: (() => void) | undefined;
	readonly children: ReactNode;
}) {
	const { t } = useTranslation("common");
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const button = useRef<HTMLButtonElement>(null);
	const [changes, setChanges] = useState(false);
	return (
		<>
			<DropdownMenu modal={false}>
				<DropdownMenuTrigger asChild>
					<button aria-label={t("more")} className={TITLE_ICON} ref={button} title={t("more")} type="button">
						<Ellipsis className="size-4" />
					</button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="min-w-48">
					{share === undefined ? null : (
						<DropdownMenuItem onClick={share}>
							<Share2 className="mr-2 size-4" />
							{t("record.share")}
						</DropdownMenuItem>
					)}
					<DropdownMenuItem onClick={() => setChanges(true)}>
						<History className="mr-2 size-4" />
						{t("changes.title")}
					</DropdownMenuItem>
					{settings !== undefined && records().writes && pathname !== settings ? (
						<DropdownMenuItem onClick={() => navigate(settings)}>
							<Settings className="mr-2 size-4" />
							{t("appSettings")}
						</DropdownMenuItem>
					) : null}
					{children ? <DropdownMenuSeparator /> : null}
					{children}
				</DropdownMenuContent>
			</DropdownMenu>
			<Changes anchor={button} app={app} onOpenChange={setChanges} open={changes} />
		</>
	);
}

/** The pages under the title: beside it, or in a row of their own where there is no room. */
function Tabs({ below, tabs }: { readonly below: boolean; readonly tabs: readonly PageTab[] }) {
	return (
		<nav
			className={cn("flex min-w-0 gap-5 self-stretch overflow-x-auto", below && "max-md:order-last max-md:w-full")}
		>
			{tabs.map(({ label, to, current }) => (
				<Link
					aria-current={current ? "page" : undefined}
					className={cn(
						"flex items-center border-y-2 border-t-transparent text-sm transition-colors",
						below && "max-md:h-10",
						current
							? "border-b-primary font-medium text-foreground"
							: "border-b-transparent text-muted-foreground hover:text-foreground",
					)}
					key={to}
					to={to}
				>
					{label}
				</Link>
			))}
		</nav>
	);
}

/** Marks the document while Pi Roam shows itself dark: the person's own choice, else the system's. */
function followScheme(): () => void {
	const root = document.documentElement;
	const system = matchMedia("(prefers-color-scheme: dark)");
	const follow = () => {
		const chosen = root.dataset.colorScheme;
		root.toggleAttribute("data-wizards-dark", chosen === undefined ? system.matches : chosen === "dark");
	};
	const watch = new MutationObserver(follow);
	watch.observe(root, { attributeFilter: ["data-color-scheme"] });
	system.addEventListener("change", follow);
	follow();
	return () => {
		watch.disconnect();
		system.removeEventListener("change", follow);
	};
}
