// The place a thing is in.

import {
	type Context,
	type Ctx,
	isChordError,
	type PiRoamPrincipal,
	type ThingId,
	ThingPlace,
} from "@earendil-works/pi-roam/v1";
import type { ServerRuntime } from "@earendil-works/pi-roam/v1/server";

export type Host = ServerRuntime["host"];

/** The place `thing` is in; none while it is gone or archived. */
export function placeOf(host: Host, thing: ThingId, context: Context): Promise<string | undefined> {
	return host.root(async (ctx: Ctx<PiRoamPrincipal>) => {
		try {
			return (await ctx.get(ThingPlace, { thing })).workspace.value;
		} catch (error) {
			if (isChordError(error, "forbidden")) return undefined;
			throw error;
		}
	}, context);
}
