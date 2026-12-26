// An app's page in Pi Roam: its pages over the thing they are shown for.

import {
	BACKGROUND_CONTEXT,
	type Context,
	collect,
	defineFacet,
	mayMake,
	sessionOf,
	type ThingId,
	Translations,
	type WorkspaceId,
	type WorkspaceKind,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	AddThing,
	type DescriptionIcon,
	type RouteShape,
	type ThingViewProps,
	thingPage,
	useLinks,
	useMe,
	usePeople,
	useThing,
	useThings,
	useWatch,
	useWorkspace,
	type WorkspaceViewProps,
	workspaceView,
} from "@earendil-works/pi-roam/v1/web";
import { useTitleRow } from "@earendil-works/pi-roam/v1/web/chrome";
import { firstOffered, useModelNotice, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { type EntryRendererProps, entryRenderer } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ComponentType, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { WizardsApp } from "../ui/platform/app.tsx";
import type { Chat, Chats } from "../ui/platform/ask.tsx";
import { type Records, setRecords } from "../ui/platform/records.ts";
import { approvalPage } from "./approval-web.tsx";
import { commandsPage } from "./commands-web.tsx";
import type { App } from "./define.ts";
import { FoldersHere } from "./folders-web.tsx";
import {
	type AppKind,
	type ApprovalRequest,
	type AppThing,
	type AskData,
	type AskEntry,
	FILE_MAX,
	type RecordMention,
} from "./kind.ts";
import { recordMentionPage } from "./mention-web.tsx";
import type { AppMessages, Maker } from "./messages.ts";
import type { ChangeSet } from "./shapes.ts";
import type { SingleKind, SingleThing } from "./single.ts";
import { recordFace, singlePage } from "./single-web.tsx";
import type { AppStart } from "./start.ts";
import { startPage } from "./start-web.tsx";
import { inPieces } from "./uploads.ts";

/** What `around` gets: the app's place, and the place whose view shows it, if one does. */
export type Around = {
	readonly workspace: WorkspaceId;
	readonly inside: WorkspaceId | undefined;
	readonly children: ReactNode;
};

type Icon = typeof DescriptionIcon;
type ViewIdOf = ReturnType<Maker["view"]>;
type Held = ThingViewProps<AppKind, ["revision"]>["held"];

export type AppPage = {
	readonly app: App;
	readonly kind: AppKind;
	readonly view: ViewIdOf;
	readonly messages: AppMessages;
	readonly entry: AskEntry;
	readonly mention: RecordMention;
	readonly approval: ApprovalRequest;
	readonly start: AppStart;
	readonly single?: SingleKind;
};

/** A thing of ours: its app's name. */
const APP = /^wizards\.([a-z]+)\.app$/;

/** Which app an address below `/mdl` belongs to. */
const OWNERS: Readonly<Record<string, string>> = {
	contacts: "contacts",
	offers: "offers",
	invoices: "invoices",
	organization: "organization",
	"organization-profile": "organization",
	"commercial-settings": "organization",
	"organization-brand": "organization",
	"organization-data": "organization",
	knowledge: "knowledge",
	setup: "setup",
	tasks: "tasks",
	projects: "projects",
	"time-tracking": "time",
};

/** An address as the view's part of Pi Roam's: `/mdl/contacts/7?tab=info` is `contacts`, `7`, `?tab=info`. */
const segmentsOf = (address: string) => {
	const [path, search] = address.split("?");
	const segments = path!.split("/").filter(Boolean).slice(1);
	return search ? [...segments, `?${search}`] : segments;
};
const ADDRESS: RouteShape<string> = {
	parse: (segments) => {
		const value = segments.length === 0 ? "" : `/mdl/${segments.join("/")}`.replace("/?", "?");
		return { value, inner: [] };
	},
	format: (address) => (address === "" ? [] : segmentsOf(address)),
};

export function appWeb(
	{ app, kind, view, messages, entry, mention, approval, start, single }: AppPage,
	page: {
		readonly icon: Icon;
		readonly start: string;
		readonly settings?: string;
		readonly pages: ComponentType;
		/** The pages choose folders on the machines of the place. */
		readonly folders?: true;
		/** What the pages need of Pi around them. */
		readonly around?: ComponentType<Around>;
		/** The app as a view of the places its records lie in. */
		readonly inPlaces?: {
			readonly view: ViewIdOf;
			readonly kinds: readonly Pick<WorkspaceKind, "name">[];
			/** Which page shows the record of `place`. */
			address(place: WorkspaceId): string;
			/** Stands below the page, out of the reach of its styles. */
			readonly foot?: ComponentType<{ readonly place: WorkspaceId }>;
		};
		/** Other apps whose records the pages change too, where the place has them and the person's role allows it. */
		readonly beside?: readonly Beside[];
	},
) {
	const besides = page.beside ?? [];
	const Pages = page.pages;
	const Around = page.around ?? (({ children }: Around) => children);
	function Screen({
		held,
		workspace,
		route,
		inside,
	}: Omit<ThingViewProps<AppKind, ["revision"], string>, "thing"> & { readonly inside?: WorkspaceId }) {
		const start = inside === undefined ? page.start : page.inPlaces!.address(inside);
		const { can } = held;
		const things = useThings(workspace);
		const others = useBesides(besides, workspace, things);
		const reached = useMemo(() => recordsOf(app.name, can), [can, app.name]);
		const me = useMe();
		const people = usePeople(workspace);
		const around = useMemo(
			() => ({
				apps: new Set(
					things.kind === "ready"
						? things.rows.flatMap(({ kind, from }) => (from === null ? (APP.exec(kind)?.[1] ?? []) : []))
						: [],
				),
				people:
					people.kind === "ready"
						? people.rows.flatMap(({ party, name }) =>
								party.kind === "person" ? [{ id: party.person as string, name }] : [],
							)
						: [],
			}),
			[things, people],
		);
		setRecords(
			reached,
			others.map(({ records }) => records),
			me?.kind === "person" ? { id: me.person, name: me.name } : undefined,
			around,
		);
		const row = useTitleRow();
		const links = useLinks();
		const go = useCallback(
			(address: string, { replace }: { readonly replace: boolean }) => {
				const piece = segmentsOf(address);
				const owner = OWNERS[piece[0] ?? ""] ?? app.name;
				// A place shows its own record; what else there is of the app is shown by the app.
				if (owner === app.name && (inside === undefined || address.split("?")[0] === start))
					return (replace ? route.replace : route.go)(address);
				const wanted = kind.name.replace(`.${app.name}.`, `.${owner}.`);
				const thing = things.kind === "ready" ? things.rows.find((row) => row.kind === wanted)?.thing : undefined;
				if (thing === undefined) toast.error(`${owner} is not in this place.`);
				else links.open({ kind: "thing", workspace, thing }, { kind: "piece", piece });
			},
			[route, things, links, workspace, inside, start, app.name, kind.name.replace],
		);
		const [adding, setAdding] = useState(false);
		const reachable = useChats(inside ?? workspace, can.read, others, links);
		const models = useSessionModels(workspace, "new");
		const noModel = useModelNotice(models.kind === "ready" ? models.rows : undefined, null) !== undefined;
		const chats = useMemo(
			(): Chats => (noModel ? { ...reachable, addModel: () => setAdding(true) } : reachable),
			[noModel, reachable],
		);
		const alone = useSingle(can.read, route.value, page.start, single !== undefined);
		return (
			<>
				<WizardsApp
					app={app}
					chats={chats}
					address={route.value || start}
					go={go}
					row={row}
					revision={[
						me?.kind === "person" ? me.person : "",
						held.data.revision,
						...around.apps,
						...around.people.map(({ id, name }) => `${id}${name}`),
						...others.map((other) => `${other.app}${other.records.writes ? "+" : ""}${other.revision}`),
					].join(" ")}
					{...(alone === undefined
						? {}
						: { share: () => links.open({ kind: "thing", workspace, thing: alone }, { kind: "settings" }) })}
					{...(page.settings === undefined ? {} : { settings: page.settings })}
				>
					{/* Drawn with every change of what can be reached: the pages ask for it while they are drawn. */}
					<Around inside={inside} workspace={workspace}>
						{page.folders ? (
							<FoldersHere workspace={workspace}>
								<Pages />
							</FoldersHere>
						) : (
							<Pages />
						)}
					</Around>
				</WizardsApp>
				{adding ? (
					<AddThing
						kind={ModelProvider}
						onAdded={() => setAdding(false)}
						onClose={() => setAdding(false)}
						workspace={workspace}
					/>
				) : null}
			</>
		);
	}
	const pieceOf = (id: string) => segmentsOf(`${page.start}/${id}`);
	const Foot = page.inPlaces?.foot;
	const Face = single && recordFace({ app, kind }, pieceOf);
	/** The app of a place above, at the record of this one; for who has not the app, the record itself. */
	function InPlace({ workspace, route }: WorkspaceViewProps<readonly [], string>) {
		const apps = useThings(workspace, { kind });
		const above = apps.kind === "ready" ? apps.rows.findLast((row) => row.letIn !== false) : undefined;
		const place = above?.from ?? workspace;
		const other = useThing(kind, place, above?.thing as AppThing | undefined, ["revision"]);
		// Pi lists what is above to a guest of this place too, but gives it only where the app is.
		const alone = apps.kind === "ready" && (above === undefined || other.kind === "unavailable");
		const singles = useThings(workspace, { kind: single ?? kind, from: "here" });
		const own = useThing(
			single ?? (kind as unknown as SingleKind),
			workspace,
			(alone && singles.kind === "ready" ? singles.rows[0]?.thing : undefined) as SingleThing | undefined,
			["revision"],
		);
		const shown = alone ? (
			own.kind === "ready" && Face ? (
				<Face held={own.held} workspace={workspace} />
			) : null
		) : other.kind === "ready" ? (
			<Screen held={other.held} inside={workspace} route={route} workspace={place} />
		) : null;
		return shown === null ? null : (
			<div className="wizards-in-place">
				{shown}
				{Foot && (
					<div className="wizards-foot">
						<Foot place={workspace} />
					</div>
				)}
			</div>
		);
	}
	return defineFacet((_host, self) => {
		collect(self, Translations, messages.translations);
		entryRenderer(self, entry, AskBody);
		if (Object.values(app.actions ?? {}).some((action) => action.approval)) approvalPage(self, approval, messages);
		if (single !== undefined && Face) singlePage(self, { messages, single }, { icon: page.icon, face: Face });
		if (page.inPlaces !== undefined)
			workspaceView(self, {
				id: page.inPlaces.view,
				title: messages.message("overview"),
				component: InPlace,
				kinds: page.inPlaces.kinds,
				route: ADDRESS,
			});
		if (app.mention !== undefined)
			recordMentionPage(self, { app, kind, messages, mention }, app.mention, {
				icon: page.icon,
				pieceOf,
			});
		startPage(self, { app, kind, messages, start, icon: page.icon });
		commandsPage(self, { app, kind, messages }, { ...page, segmentsOf });
		thingPage(self, kind, {
			title: messages.message("title"),
			icon: page.icon,
			views: [
				{
					id: view,
					title: messages.message("title"),
					area: "main",
					component: Screen,
					route: ADDRESS,
					read: ["revision"],
				},
			],
		});
	});
}

/** The thing of the record the address shows. */
function useSingle(read: Held["can"]["read"], address: string, start: string, some: boolean): ThingId | undefined {
	const id = some ? new RegExp(`^${start}/([^/?]{1,40})`).exec(address)?.[1] : undefined;
	const [found, setFound] = useState<{ readonly id: string; readonly thing: ThingId }>();
	useEffect(() => {
		if (id === undefined || read === undefined) return;
		const stop = new AbortController();
		read.single({ id }, at(stop.signal)).then(
			(thing) => thing !== null && !stop.signal.aborted && setFound({ id, thing }),
			() => {},
		);
		return () => stop.abort();
	}, [id, read]);
	return found !== undefined && found.id === id ? found.thing : undefined;
}

type Beside = Pick<AppPage, "app" | "kind">;
type OtherHeld = {
	readonly app: string;
	readonly records: Records;
	readonly revision: number;
	readonly read: Held["can"]["read"];
};

/** The other apps of the same place, each held while the page is open; `apps` never changes, so neither does the order. */
function useBesides(
	apps: readonly Beside[],
	workspace: WorkspaceId,
	things: ReturnType<typeof useThings>,
): OtherHeld[] {
	const held: OtherHeld[] = [];
	for (const { app, kind } of apps) {
		const row = things.kind === "ready" ? things.rows.find((one) => one.kind === kind.name) : undefined;
		// biome-ignore lint/correctness/useHookAtTopLevel: as many as there are apps, always in the same order
		const other = useThing(kind, workspace, row?.thing as AppThing | undefined, ["revision"]);
		if (other.kind === "ready")
			held.push({
				app: app.name,
				records: recordsOf(app.name, other.held.can),
				revision: other.held.data.revision,
				read: other.held.can.read,
			});
	}
	return held;
}

const NOTHING = [] as const;
const PLACE = ["info", "children"] as const;
/** At most so many chats are offered, the last used ones. */
const CHATS_MAX = 20;

type Starting = {
	readonly place: WorkspaceId;
	readonly name: string;
	readonly started: (chat: Chat | undefined) => void;
	readonly failed: (error: unknown) => void;
};

/**
 * Starts a chat in a place, held only for that, with the model and the privacy Pi's own start gives one there; gives
 * none where the person may not.
 */
function useStart(workspace: WorkspaceId) {
	const [starting, setStarting] = useState<Starting>();
	const place = starting?.place;
	const there = useWorkspace(place, NOTHING);
	const makes = useWatch(there.kind === "ready" ? there.held.can.present?.makes : undefined);
	const models = useSessionModels(place, "new");
	const nearest = useNearestDefaults(place ?? workspace);
	useEffect(() => {
		if (starting === undefined || there.kind === "loading") return;
		const { name, started, failed } = starting;
		const end = (tell: () => void) => {
			setStarting(undefined);
			tell();
		};
		const make = there.kind === "ready" ? there.held.can.make : undefined;
		if (there.kind === "failed") return end(() => failed(new Error(there.error)));
		if (make === undefined || (makes !== undefined && !mayMake(makes, SessionWorkspace)))
			return end(() => started(undefined));
		if (nearest.kind === "failed") return end(() => failed(new Error(nearest.error)));
		if (models.kind === "failed") return end(() => failed(new Error(models.error)));
		if (models.kind === "unavailable") return end(() => failed(new Error(models.why)));
		if (makes === undefined || nearest.kind === "loading" || models.kind === "loading") return;
		const { defaults } = nearest;
		const input = {
			model: defaults?.model ?? firstOffered(models.rows),
			...(defaults?.shared === false ? { shared: false } : {}),
		};
		end(() =>
			make
				.makeWorkspace({ kind: SessionWorkspace.name, name, input }, at())
				.then(({ workspace }) => started({ id: workspace, name }), failed),
		);
	}, [starting, there, makes, models, nearest]);
	return useCallback(
		(place: string, name: string) =>
			new Promise<Chat | undefined>((started, failed) =>
				setStarting({ place: place as WorkspaceId, name, started, failed }),
			),
		[],
	);
}

/**
 * The chats next to an app: those right below its place, or the one it is in. A prompt on a record of an app beside it
 * goes through that app.
 */
function useChats(
	workspace: WorkspaceId,
	read: Held["can"]["read"],
	others: readonly OtherHeld[],
	links: ReturnType<typeof useLinks>,
): Chats {
	const startIn = useStart(workspace);
	const beside = useRef(others);
	beside.current = others;
	const readOf = useCallback((name: string) => beside.current.find(({ app }) => app === name)?.read, []);
	const place = useWorkspace(workspace, PLACE);
	const held = place.kind === "ready" ? place.held : undefined;
	const makes = useWatch(held?.can.present?.makes);
	const make = held?.can.make;
	const info = held?.data.info;
	const children = held?.data.children.rows;
	return useMemo((): Chats => {
		const here: Chat[] =
			info?.kind === SessionWorkspace.name
				? [{ id: workspace, name: info.name }]
				: (children ?? [])
						.filter(({ kind, presence }) => kind === SessionWorkspace.name && presence.kind === "present")
						.sort((a, b) => touched(b) - touched(a))
						.slice(0, CHATS_MAX)
						.map(({ workspace, name }) => ({ id: workspace, name }));
		return {
			here: read === undefined ? [] : here,
			...(read === undefined || make === undefined || makes === undefined || !mayMake(makes, SessionWorkspace)
				? {}
				: {
						start: async (name: string, place?: string) => {
							const made =
								(place === undefined ? undefined : await startIn(place, name)) ??
								(await startIn(workspace, name));
							if (made === undefined) throw new Error("You may not start a chat here.");
							return made;
						},
					}),
			suggest: async ({ id: chat }, { entity, id }, language, signal) =>
				read!.suggest({ session: sessionOf(chat as WorkspaceId), entity, id, language }, at(signal)),
			send: async ({ id }, { at: pointed, passage, text, offered }, requestId) => {
				const owner = /^(.+)\./.exec(pointed[0]?.entity ?? "")?.[1];
				const from = owner === undefined ? read : readOf(owner);
				await (from ?? read)!.ask(
					{
						session: sessionOf(id as WorkspaceId),
						at:
							from === undefined
								? []
								: pointed.map((one) => ({ ...one, entity: one.entity.split(".").at(-1)! })),
						text,
						requestId,
						...(passage === undefined ? {} : { passage }),
						...(offered === undefined ? {} : { offered: [...offered] }),
					},
					at(),
				);
			},
			open: ({ id }) => links.open({ kind: "workspace", workspace: id as WorkspaceId }),
		};
	}, [workspace, info, children, makes, make, read, readOf, startIn, links]);
}

const touched = ({ presence }: { readonly presence: { readonly kind: string; readonly touchedAt?: number } }) =>
	presence.touchedAt ?? 0;

/** A person's prompt on something they pointed at, in the chat. */
function AskBody({ entry }: EntryRendererProps<AskData>) {
	const { at, passage, text } = entry.data;
	const quiet = { opacity: 0.7, fontSize: "0.9em", borderInlineStart: "2px solid", paddingInlineStart: 8 };
	return (
		<div style={{ display: "grid", gap: 6 }}>
			{at.length === 0 ? null : (
				<div style={quiet}>
					{at.map(({ entity, id, title, label, value }) => (
						<div key={`${entity} ${id} ${label}`}>
							{value === title ? `${label}: ${title}` : `${title} · ${label}: ${value}`}
						</div>
					))}
				</div>
			)}
			{passage === undefined ? null : <div style={quiet}>{passage}</div>}
			<div style={{ whiteSpace: "pre-wrap" }}>{text}</div>
		</div>
	);
}

const at = (signal?: AbortSignal): Context =>
	signal === undefined ? BACKGROUND_CONTEXT : withAbortSignal(signal, BACKGROUND_CONTEXT);

function recordsOf(app: string, { read, write }: Held["can"]): Records {
	const reading = () => {
		if (read === undefined) throw new Error("wizards: this app can't be read here");
		return read;
	};
	const writing = () => {
		if (write === undefined) throw new Error("wizards: nothing can be changed here");
		return write;
	};
	return {
		app,
		writes: write !== undefined,
		find: (query, signal) => reading().find(query, at(signal)),
		record: (entity, id, signal) => reading().record({ entity, id }, at(signal)),
		asked: async (signal) => reading().asked({}, at(signal)),
		forget: async (id) => {
			await reading().forget({ id }, at());
		},
		recent: async (signal) => [...(await reading().recent({}, at(signal)))] as ChangeSet[],
		look: async (look, input, signal) =>
			JSON.parse(await reading().look({ look, ...(input === undefined ? {} : { input }) }, at(signal))),
		file: async (entity, id, field, signal) => {
			const { name, mime, base64 } = await reading().file({ entity, id, field }, at(signal));
			return new File([Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0))], name, { type: mime });
		},
		keep: async (file) => {
			if (file.size > FILE_MAX) throw new Error(`${file.name}: ${FILE_MAX / 1024 / 1024} MB max.`);
			const name = file.name.slice(-200);
			const { id, text } = await inPieces(new Uint8Array(await file.arrayBuffer()), (piece) =>
				writing().keep({ name, mime: file.type, ...piece }, at()),
			);
			return { id: id!, text };
		},
		change: async (changes) => {
			const { set, ids } = await writing().change({ changes }, at());
			return { set, ids: [...ids] };
		},
		act: (action, id, input) =>
			writing().act(
				{ action, ...(id === undefined ? {} : { id }), ...(input === undefined ? {} : { input }) },
				at(),
			),
		undo: async (set) => {
			await writing().undo({ set }, at());
		},
		pdf: async (entity, id) => {
			const { name, base64 } = await reading().pdf({ entity, id }, at());
			const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
			return { name, blob: new Blob([bytes], { type: "application/pdf" }) };
		},
	};
}
