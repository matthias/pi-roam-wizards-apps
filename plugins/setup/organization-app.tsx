// The app "Organization": it sets the first organization up, and from then on leads to its place, at first to its Setup, drawn by the coding app with its chats and apps in the sidebar.
// A hosted Pi opens with it (`server.ts`).

import { Container, Stack, Text } from "@earendil-works/elanor-react";
import {
	BACKGROUND_CONTEXT,
	mayMake,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	ThingKindsView,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { ControlPlugins } from "@earendil-works/pi-roam/v1/control";
import {
	type AppProps,
	useAction,
	useHeld,
	useHost,
	useLinks,
	useMessages,
	useThing,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { AppTiles } from "@earendil-works/pi-roam/v1/web/chrome";
import { useEffect, useRef, useState } from "react";
import type { AppThing } from "../../kit/kind.ts";
import { OrganizationStart } from "../../ui/platform/organization-start.tsx";
import { APPS } from "./all.ts";
import { organizationMessages as messages, OrganizationPlace, parts as setup } from "./contract.ts";
import { type Going, goesOn, keepGoing, stopGoing } from "./going.ts";
import {
	INSTALLED,
	install,
	installThemes,
	installWizards,
	lacksThemes,
	lacksWizards,
	OFFERS_WIZARDS,
} from "./install.ts";
import { makeOrganization, thereOf } from "./make.ts";

const INFO = ["info"] as const;
const CHILDREN = ["children", "makes"] as const;

const KINDS = ["kinds"] as const;

const IN_CODING = { kind: "app", app: CodingApp } as const;

export function OrganizationAppView({ focus }: AppProps) {
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	if (focus === null) return <Start />;
	if (pi.kind === "loading") return null;
	const atPi = focus.kind === "workspace" && pi.kind === "ready" && focus.workspace === pi.held.data.info.workspace;
	return atPi ? <Start /> : <Onward to={focus} />;
}

/** Moves on in place: Back doesn't come here again. */
function Onward({ to }: { readonly to: NonNullable<AppProps["focus"]> }) {
	const links = useLinks();
	useEffect(() => links.replace(to, IN_CODING), [to, links]);
	return null;
}

/** Into the organization, and to its Setup until that is finished. */
function Into({ workspace }: { readonly workspace: WorkspaceId }) {
	const things = useThings(workspace);
	const thing = things.kind === "ready" ? things.rows.find(({ kind }) => kind === setup.kind.name)?.thing : undefined;
	const held = useThing(setup.kind, workspace, thing as AppThing | undefined, []);
	const read = held.kind === "ready" ? held.held.can.read : undefined;
	const writes = held.kind === "ready" && held.held.can.write !== undefined;
	const [finished, setFinished] = useState<boolean>();
	useEffect(() => {
		if (read === undefined) return;
		read.record({ entity: "state", id: "only" }, BACKGROUND_CONTEXT).then(
			(page) => setFinished(Boolean(page?.row.finished)),
			// The place opens either way.
			() => setFinished(true),
		);
	}, [read]);
	if (things.kind === "loading" || (thing !== undefined && held.kind === "loading")) return null;
	if (thing === undefined || !writes || finished === true) return <Onward to={{ kind: "workspace", workspace }} />;
	return finished === undefined ? null : <Onward to={{ kind: "thing", workspace, thing }} />;
}

function Start() {
	const { t } = useMessages(messages);
	const links = useLinks();
	const pi = useWorkspace(PI_WORKSPACE, CHILDREN);
	const places =
		pi.kind === "ready"
			? pi.held.data.children.rows.filter(({ kind }) => kind === OrganizationPlace.name)
			: undefined;
	// Stays while it is being made: the place is there before the page has gone on to it.
	const [setsUp, setSetsUp] = useState(false);
	if (pi.kind === "loading") return null;
	const only = places?.length === 1 ? places[0] : undefined;
	if (only !== undefined && !setsUp) return <Into workspace={only.workspace} />;
	const mayStart = pi.kind === "ready" && mayMake(pi.held.data.makes, OrganizationPlace);
	if (mayStart && (setsUp || places?.length === 0)) return <SetUp onBusy={setSetsUp} />;
	return (
		<Container>
			<Stack>
				<h1>{t("organization")}</h1>
				{places === undefined || places.length === 0 ? (
					<Text render={<p />}>{t("noOrganization")}</Text>
				) : (
					places.map(({ workspace, name }) => (
						<a key={workspace} href={links.href({ kind: "workspace", workspace }, IN_CODING)}>
							{name}
						</a>
					))
				)}
				<AppTiles />
			</Stack>
		</Container>
	);
}

/** The first organization: the apps it is to have are installed where they are missing, then its place is made. */
function SetUp({ onBusy }: { readonly onBusy: (busy: boolean) => void }) {
	// Only the owner is let in.
	const control = useHeld(ControlPlugins, {}, INSTALLED);
	const starting = useAction();
	const [doing, setDoing] = useState<"installing" | "making">();
	const host = useHost<PiRoamPrincipal>();
	const view = useHeld(ThingKindsView, {}, KINDS);
	const things = useThings(PI_WORKSPACE);
	const [going] = useState(goesOn);
	const start = useRef<(going: Going) => Promise<void>>(undefined);
	const ready = control.kind === "ready" && view.kind === "ready" && things.kind === "ready";
	useEffect(() => {
		if (ready && going !== undefined) void start.current?.(going);
	}, [ready, going]);
	if (control.kind === "loading" || view.kind !== "ready" || things.kind === "loading") return null;
	const there = things.kind === "ready" ? thereOf(things.rows.filter(({ from }) => from === null)) : [];
	// Setup is this plugin: it comes along and is no choice.
	const apps = APPS.filter(({ app }) => app !== setup.app).map(({ app, kind }) => ({
		...app,
		missing: view.held.data.kinds[kind.name] === undefined,
		moves: there.some((one) => one.app === app.name),
	}));
	start.current = async (asked) => {
		const { name, apps, wizards, themes } = asked;
		keepGoing(asked);
		onBusy(true);
		await starting.run(async (context) => {
			try {
				if (control.kind === "ready") {
					setDoing("installing");
					if (themes) await installThemes(control.held, context);
					await install(control.held, apps, context);
					if (wizards) await installWizards(control.held, context);
				}
				setDoing("making");
				await makeOrganization(
					(workspace, context) => host.get(Workspace, { workspace }, context),
					{ name, apps, there },
					context,
				);
				stopGoing();
			} catch (error) {
				// Cut off, it goes on where the page is there again; failed, the person sees why.
				if (!context.abortSignal?.aborted) stopGoing();
				throw error;
			}
		});
		setDoing(undefined);
		onBusy(false);
	};
	return (
		<OrganizationStart
			apps={apps}
			doing={doing}
			error={starting.error}
			installs={control.kind === "ready"}
			named={going?.name}
			offersThemes={control.kind === "ready" && lacksThemes(control.held)}
			offersWizards={OFFERS_WIZARDS && control.kind === "ready" && lacksWizards(control.held)}
			onStart={(name, picked, also) => void start.current?.({ name, apps: [...picked, setup.app.name], ...also })}
		/>
	);
}
