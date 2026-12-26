// The page `start.ts` tells of, and the row in the sidebar that leads to it until the app is somewhere.

import { SideNavigation } from "@earendil-works/elanor-react";
import {
	collect,
	type FacetSelf,
	mayMake,
	PI_WORKSPACE,
	type ThingId,
	type ViewId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	type AppProps,
	Apps,
	appView,
	type DescriptionIcon,
	useAction,
	useLinks,
	useMakeIn,
	useMessages,
	useRegistry,
	useSelection,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { type ReactNode, useEffect, useMemo } from "react";
import { StartPage } from "../ui/platform/start-page.tsx";
import type { App } from "./define.ts";
import type { AppKind } from "./kind.ts";
import type { AppMessages } from "./messages.ts";
import { type AppStart, ORGANIZATION_PLACE, ORGANIZATION_START } from "./start.ts";

/** Things are shown next to the chats. */
const IN_CODING = { kind: "app", app: CodingApp } as const;
const PLACE = ["info", "children", "makes"] as const;

/** Where an app of ours is: its place and its thing. */
type At = { readonly workspace: WorkspaceId; readonly thing: ThingId };

/** As the sidebar draws its own rows. */
const ROW = { display: "flex", alignItems: "center", gap: 8, paddingInlineStart: 6, fontSize: 14 } as const;

/** A row of the sidebar that leads to one of our pages. */
export function RailRow({
	icon,
	pi,
	page,
	children,
}: {
	readonly icon: ReactNode;
	/** Pi's own id: an address can't be made of `PI_WORKSPACE`. */
	readonly pi: WorkspaceId;
	readonly page: ViewId;
	readonly children: ReactNode;
}) {
	const links = useLinks();
	return (
		<SideNavigation.List>
			<SideNavigation.Item data-wizards-start={page}>
				<SideNavigation.Link href={links.href({ kind: "workspace", workspace: pi }, { kind: "app", app: page })}>
					<span style={ROW}>
						{icon}
						{/* As Pi Roam names its rows' names: hidden with them while the sidebar is collapsed. */}
						<span data-coding-row-name="">{children}</span>
					</span>
				</SideNavigation.Link>
			</SideNavigation.Item>
		</SideNavigation.List>
	);
}

export function startPage(
	self: FacetSelf,
	{
		app,
		kind,
		messages,
		start,
		icon: Icon,
	}: {
		readonly app: App;
		readonly kind: AppKind;
		readonly messages: AppMessages;
		readonly start: AppStart;
		readonly icon: typeof DescriptionIcon;
	},
): void {
	/** Where this app is; nothing while that is not known. */
	function usePlaced() {
		const placed = useSelection(start.placed, { workspace: PI_WORKSPACE });
		const rows = placed.kind === "ready" ? placed.rows : undefined;
		return useMemo(() => {
			if (rows === undefined) return undefined;
			return rows.map((row): At => ({ workspace: row.parent, thing: row.row }));
		}, [rows]);
	}

	function Start({ focus }: AppProps) {
		const { t } = useMessages(messages);
		const links = useLinks();
		const makeIn = useMakeIn();
		const adding = useAction();
		const placed = usePlaced();
		const pi = useWorkspace(PI_WORKSPACE, PLACE);
		// Asked for in a place that has it, or the only one there is: nothing to choose.
		const only =
			placed?.find(({ workspace }) => workspace === focus?.workspace) ??
			(placed?.length === 1 ? placed[0] : undefined);
		useEffect(() => {
			if (only !== undefined) links.replace({ kind: "thing", ...only }, IN_CODING);
		}, [only, links]);
		if (placed === undefined || pi.kind === "loading" || only !== undefined) return null;
		const { info, makes, children } =
			pi.kind === "ready" ? pi.held.data : { info: undefined, makes: undefined, children: undefined };
		const nameOf = new Map((children?.rows ?? []).map(({ workspace, name }) => [workspace, name]));
		const organizations = (children?.rows ?? []).filter(
			(row) => (row.kind as string) === ORGANIZATION_PLACE && row.presence.kind === "present",
		);
		const has = new Set(placed.map(({ workspace }) => workspace));
		const free = [
			...organizations.map(({ workspace, name }) => ({ workspace, name })),
			...(info !== undefined && mayMake(makes, kind) ? [{ workspace: info.workspace, name: undefined }] : []),
		].filter(({ workspace }) => !has.has(workspace));
		const add = (workspace: WorkspaceId) =>
			void adding.run(async (ctx) => {
				const { thing } = await makeIn(workspace, kind, { name: t("title"), input: {} }, ctx);
				links.replace({ kind: "thing", workspace, thing }, IN_CODING);
			});
		return (
			<StartPage
				adding={adding.pending}
				error={adding.error}
				icon={<Icon />}
				intro={app.intro}
				onAdd={(id) => add(id as WorkspaceId)}
				onOpen={(id) => {
					const at = placed.find(({ workspace }) => workspace === id);
					if (at !== undefined) links.open({ kind: "thing", ...at }, IN_CODING);
				}}
				places={placed.map(({ workspace }) => ({
					id: workspace,
					name: workspace === info?.workspace ? undefined : (nameOf.get(workspace) ?? "…"),
				}))}
				title={app.label}
				// An organization comes before the Pi as a whole.
				to={free.map(({ workspace, name }) => ({ id: workspace, name }))}
			/>
		);
	}

	function RailStart() {
		const { t } = useMessages(messages);
		const placed = usePlaced();
		const pi = useWorkspace(PI_WORKSPACE, PLACE);
		// With the organization's place installed its own page sets the apps up.
		const guided = useRegistry(Apps)?.byId.has(ORGANIZATION_START) ?? false;
		if (guided || placed === undefined || placed.length > 0) return null;
		if (pi.kind !== "ready" || !mayMake(pi.held.data.makes, kind)) return null;
		return (
			<RailRow icon={<Icon />} page={start.page} pi={pi.held.data.info.workspace}>
				{t("startWith")}
			</RailRow>
		);
	}

	appView(self, { id: start.page, title: messages.message("title"), icon: Icon, component: Start });
	collect(self, CodingRailSections, [
		{ slot: "body", part: kind.name.replace(/app$/, "start"), order: 60, component: RailStart },
	]);
}
