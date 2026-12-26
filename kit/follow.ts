// Keeps an app's records in step with what Pi Roam has below their places: its projects, its chats.

import { setTimeout as pause } from "node:timers/promises";
import {
	type Ctx,
	contribute,
	type FacetHost,
	isChordError,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	type Selection,
	SelectionList,
	type SelectionRow,
	until,
	Workspace,
	type WorkspaceId,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, serveSelections } from "@earendil-works/pi-roam/v1/server";
import { ITSELF } from "./clock.ts";
import type { Maker } from "./messages.ts";
import { nearAt } from "./near.ts";
import { placeOf } from "./place.ts";
import type { Call, Records } from "./records.ts";
import { type AppStore, keptOf } from "./store.ts";

/** A place moved, or made private, changes no list. */
const EACH = 60_000;
/** Changes that come together are taken together. */
const TOGETHER = 100;

export type Followed = Pick<SelectionRow, "name" | "summary"> & { readonly place: WorkspaceId };

/** Brings one app's records in step with the rows that are its own. */
export type InStep = (at: {
	readonly records: Records;
	readonly call: Call;
	readonly rows: readonly Followed[];
	readonly ctx: Ctx<PiRoamPrincipal>;
}) => Promise<void>;

/**
 * Follows `selection` in the whole Pi. A row belongs to the app in the nearest place above it that has one, and only
 * where no place on the way is private: who reads the app's records would learn of it.
 */
export function follow(
	host: FacetHost<PiRoamPrincipal>,
	maker: Maker,
	app: string,
	store: AppStore,
	selection: Selection,
	inStep: InStep,
	/** The only places it needs to know of, for a selection with many rows. */
	only?: (records: Records, call: Call) => Promise<Iterable<string>>,
): void {
	serveSelections(host, [selection]);
	contribute(host, `${selection.name}.follow`, (self) => {
		const kept = self.registry(keptOf(app));
		const runtime = self.registry(ServerRuntime);
		const { revisions } = self.get(store.Store, {});
		const pass = async (rows: readonly SelectionRow[], ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
			const at = runtime.value.host;
			const apps = new Map<string, Records[]>();
			for (const thing of kept.value?.things() ?? []) {
				const place = await placeOf(at, thing, ctx);
				if (place !== undefined) apps.set(place, [...(apps.get(place) ?? []), kept.value!.of(thing)]);
			}
			if (apps.size === 0) return;
			const seen = new Map<string, { readonly parent: WorkspaceId | null; readonly shut: boolean }>();
			const look = async (workspace: WorkspaceId) => {
				let found = seen.get(workspace);
				if (found === undefined) {
					const info = (await ctx.get(Workspace, { workspace })).info.value;
					found = { parent: info.parent, shut: !info.present || info.private };
					seen.set(workspace, found);
				}
				return found;
			};
			const callAt = (place: string): Call => ({
				who: ITSELF,
				near: nearAt(
					at,
					async () => place as WorkspaceId,
					async () => true,
					ctx,
				),
			});
			let wanted: Set<string> | undefined;
			if (only !== undefined) {
				wanted = new Set();
				for (const [place, all] of apps)
					for (const records of all) for (const one of await only(records, callAt(place))) wanted.add(one);
			}
			const own = new Map<string, Followed[]>();
			for (const { row, name, summary } of rows) {
				const place = row as WorkspaceId;
				if (wanted !== undefined && !wanted.has(place)) continue;
				try {
					for (let one: WorkspaceId | null = place; one !== null; ) {
						if (apps.has(one)) {
							own.set(one, [...(own.get(one) ?? []), { place, name, summary }]);
							break;
						}
						const { parent, shut } = await look(one);
						if (shut) break;
						one = parent;
					}
				} catch (error) {
					// Archived or removed since the list was read: the next pass has another.
					if (!isChordError(error, "forbidden")) throw error;
				}
			}
			for (const [place, all] of apps)
				for (const records of all) await inStep({ records, call: callAt(place), rows: own.get(place) ?? [], ctx });
		};
		self.onLive(async (live) => {
			const stopped = () => live.abortSignal?.aborted === true;
			while (!stopped()) {
				try {
					await runtime.value.host.root(async (root) => {
						const ctx = root as Ctx<PiRoamPrincipal>;
						const held = await ctx.get(SelectionList, {
							screen: maker.id("follow"),
							selection: selection.name,
							workspace: PI_WORKSPACE,
						});
						// A list has a window only while it is followed.
						const watch = await held.list.watch(ctx);
						watch.start(async () => {});
						try {
							while (!stopped()) {
								while (held.list.value.moreAfter) await held.more(ctx);
								const list = held.list.value;
								const records = revisions.value;
								await pass(list.rows, ctx);
								const wake = new AbortController();
								const either = withAbortSignal(wake.signal, ctx);
								const changed = [
									until(held.list, (now) => now !== list, either),
									until(revisions, (now) => now !== records, either),
									pause(EACH, undefined, { signal: wake.signal, ref: false }),
								];
								try {
									await Promise.race(changed);
								} finally {
									wake.abort();
									await Promise.allSettled(changed);
								}
								await pause(TOGETHER);
							}
						} finally {
							await watch.stop();
						}
					}, live);
				} catch (error) {
					if (stopped() || isChordError(error, "released")) return;
					console.error(`wizards.${app}: ${error instanceof Error ? error.message : String(error)}`);
					await pause(1_000, undefined, { ref: false });
				}
			}
		});
	});
}
