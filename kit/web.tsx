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
} from "@earendil-works/pi-roam/v1/web";
import { useTitleRow } from "@earendil-works/pi-roam/v1/web/chrome";
import { useModelNotice, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { type EntryRendererProps, entryRenderer } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ComponentType, useCallback, useEffect, useMemo, useState } from "react";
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
import type { SingleKind } from "./single.ts";
import { singlePage } from "./single-web.tsx";
import type { AppStart } from "./start.ts";
import { startPage } from "./start-web.tsx";
import { inPieces } from "./uploads.ts";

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
		/** Other apps whose records the pages change too, where the place has them and the person's role allows it. */
		readonly beside?: readonly Beside[];
	},
) {
	const besides = page.beside ?? [];
	const Pages = page.pages;
	function Screen({ held, workspace, route }: ThingViewProps<AppKind, ["revision"], string>) {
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
				if (owner === app.name) return (replace ? route.replace : route.go)(address);
				const wanted = kind.name.replace(`.${app.name}.`, `.${owner}.`);
				const thing = things.kind === "ready" ? things.rows.find((row) => row.kind === wanted)?.thing : undefined;
				if (thing === undefined) toast.error(`${owner} is not in this place.`);
				else links.open({ kind: "thing", workspace, thing }, { kind: "piece", piece });
			},
			[route, things, links, workspace, app.name, kind.name.replace],
		);
		const [adding, setAdding] = useState(false);
		const reachable = useChats(workspace, can.read, links);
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
					address={route.value || page.start}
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
					{page.folders ? (
						<FoldersHere workspace={workspace}>
							<Pages />
						</FoldersHere>
					) : (
						<Pages />
					)}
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
	return defineFacet((_host, self) => {
		collect(self, Translations, messages.translations);
		entryRenderer(self, entry, AskBody);
		if (Object.values(app.actions ?? {}).some((action) => action.approval)) approvalPage(self, approval, messages);
		const pieceOf = (id: string) => segmentsOf(`${page.start}/${id}`);
		if (single !== undefined) singlePage(self, { app, kind, messages, single }, { icon: page.icon, pieceOf });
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
type OtherHeld = { readonly app: string; readonly records: Records; readonly revision: number };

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
			held.push({ app: app.name, records: recordsOf(app.name, other.held.can), revision: other.held.data.revision });
	}
	return held;
}

const PLACE = ["info", "children"] as const;
/** At most so many chats are offered, the last used ones. */
const CHATS_MAX = 20;

/** The chats next to an app: those right below its place, or the one it is in. */
function useChats(workspace: WorkspaceId, read: Held["can"]["read"], links: ReturnType<typeof useLinks>): Chats {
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
						start: async (name: string) => {
							const made = await make.makeWorkspace({ kind: SessionWorkspace.name, name, input: {} }, at());
							return { id: made.workspace, name };
						},
					}),
			send: async ({ id }, { at: pointed, passage, text }, requestId) => {
				await read!.ask(
					{
						session: sessionOf(id as WorkspaceId),
						at: [...pointed],
						text,
						requestId,
						...(passage === undefined ? {} : { passage }),
					},
					at(),
				);
			},
			open: ({ id }) => links.open({ kind: "workspace", workspace: id as WorkspaceId }),
		};
	}, [workspace, info, children, makes, make, read, links]);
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
