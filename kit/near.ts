// What is around an app: the other apps of the same place and the people of the Pi. Nothing here waits for a plugin
// that isn't there: Pi parks such a request without an error, so each is asked whether it is there now.

import type { Context, Ctx, PiRoamPrincipal, ThingId } from "@earendil-works/pi-roam/v1";
import { People } from "@earendil-works/pi-roam/v1/server";
import { type Host, placeOf } from "./place.ts";
import type { Near } from "./records.ts";
import { keptOf } from "./store.ts";

export function nearAt(
	host: Host,
	/** The place the app is in. */
	place: () => Promise<string | undefined>,
	/** Whether the caller may read a thing. */
	mayRead: (thing: ThingId) => Promise<boolean>,
	context: Context,
): Near {
	let here: Promise<string | undefined> | undefined;
	const found = new Map<string, Promise<ThingId | undefined>>();
	const thingOf = async (app: string): Promise<ThingId | undefined> => {
		here ??= place();
		const at = await here;
		for (const thing of host.usableRegistry(keptOf(app))?.value?.things() ?? [])
			if (at !== undefined && (await placeOf(host, thing, context)) === at) return thing;
		return undefined;
	};
	return {
		app: async (name, shown) => {
			let one = found.get(name);
			if (one === undefined) {
				one = thingOf(name);
				found.set(name, one);
			}
			const thing = await one;
			if (thing === undefined || (shown && !(await mayRead(thing)))) return undefined;
			return host.usableRegistry(keptOf(name))?.value?.of(thing);
		},
		person: (id) =>
			host.root(
				async (ctx: Ctx<PiRoamPrincipal>) =>
					(await (await ctx.get(People, {})).named({ person: id as never }, ctx))?.name,
				context,
			),
	};
}
