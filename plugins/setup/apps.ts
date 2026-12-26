// Which apps an organization's place was given. Each app is a plugin of its own, so a place gets those this Pi has; one that is
// installed or turned on later goes to the organizations that are there, and an app people took away stays away.

import {
	arr,
	type Ctx,
	contribute,
	eq,
	type FacetHost,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	query,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { makeThing, ThingKinds, Things, workspaceServer } from "@earendil-works/pi-roam/v1/server";
import { APPS } from "./all.ts";
import { OrganizationPlace } from "./contract.ts";
import { setupPlugin } from "./plugin.ts";

const Given = setupPlugin.table("given", {
	version: 1,
	columns: { workspace: WorkspaceId, app: str() },
	key: ["workspace", "app"],
});

const GivenApps = setupPlugin.local("given-apps", {
	version: 1,
	params: {},
	members: {
		/** Every place with the apps it was given. */
		places: method(obj({}), arr(obj({ workspace: WorkspaceId, apps: arr(str()) }))),
		give: method(obj({ workspace: WorkspaceId, apps: arr(str()) }), nul()),
		/** The place is gone. */
		forget: method(obj({ workspace: WorkspaceId }), nul()),
	},
});

export function serveApps(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(GivenApps, (_params, self) => {
		const given = self.table(Given);
		return {
			places: (_args, context) =>
				self.tx(async (tx) => {
					const found = new Map<WorkspaceId, string[]>();
					for await (const { workspace, app } of tx.rows(given, query(Given)))
						found.set(workspace, [...(found.get(workspace) ?? []), app]);
					return [...found].map(([workspace, apps]) => ({ workspace, apps }));
				}, context),
			give: ({ workspace, apps }, context) =>
				self.tx((tx) => {
					for (const app of apps) tx.put(given, { workspace, app });
					return null;
				}, context),
			forget: ({ workspace }, context) =>
				self.tx(async (tx) => {
					const rows = tx.rows(
						given,
						query(Given).where((row) => eq(row.workspace, workspace)),
					);
					for await (const { app } of rows) tx.delete(given, { workspace, app });
					return null;
				}, context),
		};
	});
	/** The apps this Pi has now. */
	let here: () => typeof APPS = () => [];
	workspaceServer(host, OrganizationPlace, {
		// Not fixed: an organization takes away what it doesn't use, and adds it again.
		making: async ({ input: { apps } }) => ({
			things: here()
				.filter(({ app }) => apps === undefined || apps.includes(app.name))
				.map(({ kind, name }) => ({ kind, name, input: {}, fixed: false })),
		}),
		// Those the person left out count too: they are not to come by themselves.
		made: async ({ thing }, context) => {
			const given = await context.get(GivenApps, {});
			await given.give({ workspace: thing, apps: here().map(({ app }) => app.name) }, context);
		},
		workspaceGone: async (workspace, context) => {
			await (await context.get(GivenApps, {})).forget({ workspace }, context);
		},
	});
	contribute(host, setupPlugin.id("new-apps"), (self) => {
		const kinds = self.registry(ThingKinds);
		here = () => APPS.filter(({ kind }) => kinds.value.has(kind.name));
		const giveNew = async (context: Ctx<PiRoamPrincipal>) => {
			const given = await context.get(GivenApps, {});
			const things = await context.get(Things, {});
			const places = await given.places({}, context);
			const by = { kind: "person", person: await things.owner({}, context) } as const;
			const states = await things.archivedOf({ workspaces: places.map(({ workspace }) => workspace) }, context);
			const live = new Set(states.filter(({ archived }) => !archived).map(({ workspace }) => workspace));
			for (const { workspace, apps } of places) {
				if (!live.has(workspace)) continue;
				for (const { app, kind, name } of here()) {
					if (apps.includes(app.name)) continue;
					// The key: a start cut off between the two writes makes no second one.
					const key = `${workspace}/${app.name}`;
					await makeThing(things, kind, { workspace, name, input: {}, by, key }, context);
					await given.give({ workspace, apps: [app.name] }, context);
				}
			}
		};
		self.onLive(giveNew);
		self.on(kinds, (_change, context) => giveNew(context));
	});
}
