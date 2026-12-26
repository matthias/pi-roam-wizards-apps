// The first organization's place. An app the person used in Pi before there was an organization moves into it with all it holds: a
// second, empty one beside it would leave their records behind.

import {
	type Context,
	type KindName,
	PI_WORKSPACE,
	type Reference,
	type ThingId,
	until,
	type Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { APPS } from "./all.ts";
import { OrganizationPlace } from "./contract.ts";

/** An app that is in Pi itself. */
export type There = { readonly app: string; readonly thing: ThingId };

export const thereOf = (rows: readonly { readonly kind: KindName; readonly thing: ThingId }[]): There[] =>
	rows.flatMap(({ kind, thing }) => {
		const found = APPS.find((one) => one.kind.name === kind);
		return found === undefined ? [] : [{ app: found.app.name, thing }];
	});

/** Makes the place `name` with `apps`, those of them that are `there` moved in. */
export async function makeOrganization(
	/** `Workspace` held for the caller, who releases it. */
	open: (workspace: WorkspaceId, context: Context) => Promise<Reference<typeof Workspace>>,
	{ name, apps, there }: { readonly name: string; readonly apps: readonly string[]; readonly there: readonly There[] },
	context: Context,
): Promise<WorkspaceId> {
	const moves = there.filter(({ app }) => apps.includes(app));
	const pi = await open(PI_WORKSPACE, context);
	try {
		const make = withTicks(pi, "make");
		if (make === undefined) throw new Error("wizards: no place can be made in this Pi");
		const input = { apps: apps.filter((app) => !moves.some((one) => one.app === app)) };
		const { workspace } = await make.makeWorkspace({ kind: OrganizationPlace.name, name, input }, context);
		if (moves.length === 0) return workspace;
		const organization = await open(workspace, context);
		try {
			const into = withTicks(organization, "move", "rename");
			if (into === undefined) throw new Error("wizards: nothing can be moved into the organization");
			// A move names the place it is from, which `PI_WORKSPACE` only stands for.
			const { workspace: from } = await until(pi.info, () => true, context);
			for (const { app, thing } of moves) {
				await into.moveThing({ thing, from }, context);
				await into.renameThing({ thing, name: APPS.find((one) => one.app.name === app)!.name }, context);
			}
		} finally {
			organization.release();
		}
		return workspace;
	} finally {
		pi.release();
	}
}
