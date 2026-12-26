// As whom an app's records are read and written, and what that caller sees of the apps around it.

import { type Caller, type Ctx, invalid, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { ITSELF } from "./clock.ts";
import type { Who } from "./define.ts";
import { foldersAt } from "./folders.ts";
import { reaches } from "./inside.ts";
import type { AppMessages } from "./messages.ts";
import { nearAt } from "./near.ts";
import { type Host, placeOf } from "./place.ts";
import type { Call, Records } from "./records.ts";

export type Reach = {
	readonly host: Host;
	/** The app's own thing. */
	readonly app: Parameters<typeof placeOf>[1];
	readonly records: Records;
	readonly caller: Caller;
	/** What the caller may do with a thing of the place. */
	readonly ticksOn: (thing: string, ctx: Ctx<PiRoamPrincipal>) => Promise<readonly string[]>;
	readonly messages: AppMessages;
};

/** Runs `fn` on the records, a refusal of the description's code told in its own words. */
export async function reaching<T>(
	{ host, app, records, caller, ticksOn, messages }: Reach,
	ctx: Ctx<PiRoamPrincipal>,
	fn: (records: Records, call: Call) => Promise<T>,
): Promise<T> {
	const place = () => placeOf(host, app, ctx);
	const near = nearAt(
		host,
		place,
		async (other) =>
			(await ticksOn(other, ctx)).includes("read") &&
			(await reaches({ host, app: other, caller, tick: "read" }, ctx)),
		ctx,
	);
	const folders = foldersAt(host, place, caller, ctx);
	try {
		return await fn(records, { who: whoOf(caller, ctx), near, folders });
	} catch (error) {
		// By its name: every plugin carries its own copy of the class.
		if (error instanceof Error && error.name === "Refused")
			throw invalid("args", error.message, { message: messages.message("refused", error.message) });
		throw error;
	}
}

function whoOf(caller: Caller, ctx: Ctx<PiRoamPrincipal>): Who {
	const principal = ctx.principal;
	if (caller.kind === "person")
		return { kind: "person", id: caller.person, name: principal?.kind === "person" ? principal.name : "" };
	if (caller.kind === "agent") return { kind: "agent", id: caller.session, name: "Agent" };
	return ITSELF;
}
