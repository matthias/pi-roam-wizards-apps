// How a hosted Pi starts: whoever runs it for an organization names that in `WIZARDS_COMPANY`. The organization's place is made
// once, for the Pi's owner; archived, renamed or removed later, it stays as people left it. Home is the app that leads
// to it, unless an owner chose another.

import { contribute, type FacetHost, type PiRoamPrincipal, str } from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { OrganizationApp, OrganizationPlace } from "./contract.ts";
import { setupPlugin } from "./plugin.ts";

/** The one row says it was made. */
const Made = setupPlugin.table("first", { version: 1, columns: { slot: str(), workspace: str() }, key: ["slot"] });
const SLOT = "first";

export function serveFirst(host: FacetHost<PiRoamPrincipal>): void {
	const name = process.env.WIZARDS_COMPANY?.trim();
	if (name === undefined || name === "") return;
	contribute(host, setupPlugin.id("first"), (self) => {
		const made = self.table(Made);
		self.onLive(async (context) => {
			const things = await context.get(Things, {});
			await things.offerDefaultApp({ app: OrganizationApp }, context);
			if ((await self.tx((tx) => tx.get(made, { slot: SLOT }), context)) !== undefined) return;
			const by = { kind: "person", person: await things.owner({}, context) } as const;
			const { workspace } = await makeWorkspace(
				things,
				OrganizationPlace,
				{ workspace: await things.pi({}, context), name, input: {}, by },
				context,
			);
			await self.tx((tx) => tx.put(made, { slot: SLOT, workspace }), context);
		});
	});
}
