// What an app does on its own, without anyone looking: once a minute, for each of its things.

import { BACKGROUND_CONTEXT, contribute, type FacetHost, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import type { Who } from "./define.ts";
import { foldersAt } from "./folders.ts";
import type { Maker } from "./messages.ts";
import { nearAt } from "./near.ts";
import { placeOf } from "./place.ts";
import type { Call, Records } from "./records.ts";
import { keptOf } from "./store.ts";

const MINUTE = 60_000;
/** The Pi starts its plugins first. */
const FIRST = 5_000;

/** The app itself, writing without a person. */
export const ITSELF: Who = { kind: "server", id: "server", name: "wizards" };

export type Minutely = (records: Records, call: Call) => Promise<void>;

export function eachMinute(host: FacetHost<PiRoamPrincipal>, maker: Maker, app: string, run: Minutely): void {
	contribute(host, maker.id("clock"), (self) => {
		const kept = self.registry(keptOf(app));
		const runtime = self.registry(ServerRuntime);
		self.open(
			async () => {
				let running = false;
				const tick = async () => {
					if (running) return;
					running = true;
					try {
						for (const thing of kept.value?.things() ?? []) {
							const at = runtime.value.host;
							const place = await placeOf(at, thing, BACKGROUND_CONTEXT);
							// Archived with its place.
							if (place === undefined) continue;
							const here = async () => place;
							await run(kept.value!.of(thing), {
								who: ITSELF,
								near: nearAt(at, here, async () => true, BACKGROUND_CONTEXT),
								folders: foldersAt(at, here, { kind: "server" }, BACKGROUND_CONTEXT),
							});
						}
					} catch (error) {
						console.error(`wizards.${app}: ${error instanceof Error ? error.message : String(error)}`);
					} finally {
						running = false;
					}
				};
				const first = setTimeout(tick, FIRST).unref();
				const each = setInterval(tick, MINUTE).unref();
				return () => {
					clearTimeout(first);
					clearInterval(each);
				};
			},
			(stop) => stop(),
		);
	});
}
