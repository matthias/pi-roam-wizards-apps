// Who reaches an app's records. Pi Roam lets whoever has a role in a place use the things of the places above it: a
// client let in on one project would get every project, offer and invoice. So a person needs a role where the app
// itself is; and an agent works for all who can write to it, so everybody in its chat needs one.

import {
	type Caller,
	type Ctx,
	callerKeyOf,
	forbidden,
	type PiRoamPrincipal,
	ShareList,
	type ThingId,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Gives } from "@earendil-works/pi-roam/v1/server";
import type { AppMessages } from "./messages.ts";
import { type Host, placeOf } from "./place.ts";

const NO_THING = "" as ThingId;

type Asked = {
	readonly host: Host;
	readonly app: ThingId;
	readonly caller: Caller;
	readonly tick: "read" | "write";
};

/** Whether `caller` has `app` where it is, and not only from a place below it. */
export async function reaches({ host, app, caller, tick }: Asked, context: Ctx<PiRoamPrincipal>): Promise<boolean> {
	if (caller.kind === "server") return true;
	const home = (await placeOf(host, app, context)) as WorkspaceId | undefined;
	if (home === undefined) return false;
	return host.root(async (ctx: Ctx<PiRoamPrincipal>) => {
		const may = async (person: Caller, wanted: "read" | "write"): Promise<boolean> => {
			const { answers } = await ctx.get(Gives, { workspace: home, callerKey: callerKeyOf(person) });
			return (await until(answers, () => true, ctx))[app]?.ticks.includes(wanted) === true;
		};
		if (caller.kind === "person") return may(caller, tick);
		const people = async (workspace: WorkspaceId, thing: ThingId) => {
			const { list } = await ctx.get(ShareList, { workspace, thing });
			return (await until(list, () => true, ctx)).rows;
		};
		const there = await people(home, app);
		for (const { party, partyKey, role } of await people(caller.session as string as WorkspaceId, NO_THING)) {
			// Who only reads the chat learns what its agents read, but asks them for nothing.
			const wanted = role === "viewer" ? "read" : tick;
			if (party.kind === "person" && !(await may({ kind: "person", person: party.person }, wanted))) return false;
			if (party.kind === "group") {
				const row = there.find((one) => one.partyKey === partyKey);
				if (row === undefined || (wanted === "write" && row.role === "viewer")) return false;
			}
		}
		return true;
	}, context);
}

/** Refuses a caller who has the app only from a place below it. */
export async function insideOnly(
	{ messages, ...asked }: Asked & { readonly messages: AppMessages },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	if (await reaches(asked, ctx)) return;
	const person = asked.caller.kind === "person";
	throw forbidden(
		person
			? "wizards: this app belongs to a place you are not in"
			: "wizards: somebody in this chat may not do this where the app is, so its agents can't either. Tell the person: " +
					"a private chat, without them, can.",
		{ message: messages.message(person ? "notInside" : "notAllInside") },
	);
}
