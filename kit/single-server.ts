// Keeps one thing per record (`single.ts`): made with the record in the place of its app, or in the one the record
// says (`Entity.liesIn`), named like it, gone with it.
// Records from before have theirs made at the start.

import { setTimeout as pause } from "node:timers/promises";
import {
	BACKGROUND_CONTEXT,
	type Context,
	callerKeyOf,
	contribute,
	type FacetHost,
	invalid,
	isChordError,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	query,
	str,
	ThingId,
	union,
	until,
	type WorkspaceId,
	WorkspaceId as WorkspaceIdOf,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { Gives, makeThing, ServerRuntime, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import { reaching } from "./call.ts";
import type { App } from "./define.ts";
import type { AppMessages, Maker } from "./messages.ts";
import { printed } from "./pdf.ts";
import { placeOf } from "./place.ts";
import type { SingleKind } from "./single.ts";
import { type AppStore, keptOf } from "./store.ts";

const MINUTE = 60_000;
/** So many things are made at once; others of the Pi write between them. */
const AT_ONCE = 10;
const NAME_MAX = 200;

const At = obj({ app: ThingId, id: str() });

export function singles(maker: Maker, app: App, kind: SingleKind, store: AppStore, messages: AppMessages) {
	const entity = app.mention!;
	const Table = maker.table("singles", {
		version: 1,
		columns: { app: ThingId, id: str(), thing: ThingId, name: str(), place: WorkspaceIdOf },
		key: ["app", "id"],
	});
	type Line = { app: ThingId; id: string; thing: ThingId; name: string; place: WorkspaceId };

	const Singles = maker.local("singles", {
		version: 1,
		params: {},
		members: {
			/** The record a thing leads to. */
			at: method(obj({ thing: ThingId }), union([At, nul()])),
			/** The thing of a record; none while it isn't made yet. */
			of: method(At, union([ThingId, nul()])),
			/** A thing is gone: a record that is still there gets it again. */
			gone: method(obj({ thing: ThingId }), nul()),
		},
	});

	const serve = (host: FacetHost<PiRoamPrincipal>): void => {
		host.serve(Singles, (_params, self) => {
			const table = self.table(Table);
			const lines = new Map<string, Line>();
			const byThing = new Map<ThingId, Line>();
			const keyOf = (of: { readonly app: ThingId; readonly id: string }) => `${of.app}:${of.id}`;
			const things = self.get(Things, {});
			const { revisions } = self.get(store.Store, {});
			const kept = self.registry(keptOf(app.name));
			const runtime = self.registry(ServerRuntime);

			const put = async (line: Line) => {
				await self.tx((tx) => tx.put(table, line), BACKGROUND_CONTEXT);
				lines.set(keyOf(line), line);
				byThing.set(line.thing, line);
			};
			const drop = async (line: Line) => {
				await self.tx((tx) => tx.delete(table, { app: line.app, id: line.id }), BACKGROUND_CONTEXT);
				lines.delete(keyOf(line));
				byThing.delete(line.thing);
			};

			/** Those of `places` that are there and not archived. */
			const liveOf = async (places: ReadonlySet<string>, context: Context): Promise<ReadonlySet<string>> => {
				if (places.size === 0) return places;
				const found = await things.archivedOf({ workspaces: [...places] as WorkspaceId[] }, context);
				return new Set(found.filter(({ archived }) => !archived).map(({ workspace }) => workspace as string));
			};

			/** Brings the things in step with the records as they are now; `names`: also those people renamed in Pi. */
			const pass = async (signal: AbortSignal, names: boolean) => {
				const context = withAbortSignal(signal, BACKGROUND_CONTEXT);
				const wanted = new Map<string, Omit<Line, "thing">>();
				/** Not in reach now, but not gone. */
				const resting = new Set<ThingId>();
				const asleep = new Set<string>();
				const now = kept.value;
				// The Pi stops, or the app is being replaced: nothing is known, so nothing is gone.
				if (now === undefined) return;
				for (const thing of now.things()) {
					const place = (await placeOf(runtime.value.host, thing, context)) as WorkspaceId | undefined;
					if (place === undefined) {
						resting.add(thing);
						continue;
					}
					const places = await now.of(thing).places(entity);
					const live = await liveOf(new Set(places.values()), context);
					for (const [id, title] of await now.of(thing).titles(entity)) {
						const name = title.trim().slice(0, NAME_MAX) || app.entities[entity]!.label.en;
						const own = places.get(id);
						if (own === undefined) wanted.set(`${thing}:${id}`, { app: thing, id, name, place });
						else if (live.has(own))
							wanted.set(`${thing}:${id}`, { app: thing, id, name, place: own as WorkspaceId });
						// Its place is archived, and it with it.
						else asleep.add(`${thing}:${id}`);
					}
				}
				// What goes takes its roles with it: only for an app the Pi itself says is gone, or a record that is.
				const known = new Set(now.things());
				for (const app of new Set([...lines.values()].map(({ app }) => app)))
					if (!known.has(app) && (await things.kindOf({ thing: app }, context)) !== null) resting.add(app);
				const renamed = new Set<Line>();
				if (names)
					for (const line of lines.values()) {
						const name = await things.nameOf({ thing: line.thing }, context);
						if (name !== null && name !== line.name) renamed.add(line);
					}
				const work: (() => Promise<void>)[] = [];
				for (const [key, line] of lines)
					if (!wanted.has(key) && !asleep.has(key) && !resting.has(line.app))
						work.push(async () => {
							await things.remove({ thing: line.thing }, context);
							await drop(line);
						});
				for (const [key, line] of wanted) {
					const has = lines.get(key);
					if (has === undefined || has.place !== line.place)
						work.push(async () => {
							// No server code moves a thing: made again under its id, with the roles of the new place.
							if (has !== undefined) await things.remove({ thing: has.thing }, context);
							const by = { kind: "plugin", plugin: maker.name } as const;
							const { place: workspace, name } = line;
							const made = await makeThing(things, kind, { workspace, name, input: {}, by, key }, context);
							await put({ ...line, thing: made.thing });
						});
					else if (has.name !== line.name || renamed.has(has))
						work.push(async () => {
							await things.rename({ thing: has.thing, name: line.name }, context);
							await put({ ...line, thing: has.thing });
						});
				}
				for (let at = 0; at < work.length && !signal.aborted; at += AT_ONCE)
					await Promise.all(work.slice(at, at + AT_ONCE).map((one) => one()));
			};

			self.open(
				async (context) => {
					for await (const line of table.rows(query(Table), context)) {
						lines.set(keyOf(line), line);
						byThing.set(line.thing, line);
					}
					const stop = new AbortController();
					void (async () => {
						let names = true;
						while (!stop.signal.aborted) {
							const seen = revisions.value;
							try {
								await pass(stop.signal, names);
							} catch (error) {
								if (stop.signal.aborted || isChordError(error, "released")) return;
								console.error(`wizards.${app.name}: ${error instanceof Error ? error.message : String(error)}`);
								await pause(1_000);
							}
							// An app moved to another place or a thing renamed changes no record: looked for once a minute.
							const wake = new AbortController();
							const signal = AbortSignal.any([wake.signal, stop.signal]);
							const minute = await Promise.race([
								until(revisions, (now) => now !== seen, withAbortSignal(signal, BACKGROUND_CONTEXT)).then(
									() => false,
								),
								pause(MINUTE, true, { signal, ref: false }),
							]).catch(() => undefined);
							// The Pi stops: what is followed ends first.
							if (minute === undefined) return;
							names = minute;
							wake.abort();
						}
					})();
					return stop;
				},
				(stop) => stop.abort(),
			);

			return {
				at: async ({ thing }) => {
					const line = byThing.get(thing);
					return line === undefined ? null : { app: line.app, id: line.id };
				},
				of: async (of) => lines.get(keyOf(of))?.thing ?? null,
				gone: async ({ thing }) => {
					const line = byThing.get(thing);
					if (line !== undefined) await drop(line);
					return null;
				},
			};
		});
		contribute(host, maker.id("singles-held"), (self) => void self.get(Singles, {}));

		thingServer(host, kind, {
			deleted: async (thing, ctx) => {
				await (await ctx.get(Singles, {})).gone({ thing }, ctx);
			},
			implement: ({ workspace, thing, caller, self }) => {
				const all = self.get(Singles, {});
				const kept = self.registry(keptOf(app.name));
				const runtime = self.registry(ServerRuntime);
				const gives = self.get(Gives, { workspace, callerKey: callerKeyOf(caller) });
				const { revisions } = self.get(store.Store, {});

				type On = Parameters<typeof reaching>[2];
				const on = async <T>(
					ctx: Parameters<typeof reaching>[1],
					fn: (id: string, ...given: Parameters<On>) => Promise<T>,
				): Promise<T | null> => {
					const at = await all.at({ thing }, ctx);
					if (at === null) return null;
					const { host } = runtime.value;
					// The app went to another place: who is let in there is asked there.
					const own = (await kept.value!.of(at.app).places(entity)).get(at.id);
					if ((own ?? (await placeOf(host, at.app, ctx))) !== (await placeOf(host, thing, ctx))) return null;
					return reaching(
						{
							host,
							app: at.app,
							records: kept.value!.of(at.app),
							caller,
							ticksOn: async (one, within) =>
								caller.kind === "server"
									? ["read", "write"]
									: ((await until(gives.answers, () => true, within))[one]?.ticks ?? []),
							messages,
						},
						ctx,
						(records, call) => fn(at.id, records, call),
					);
				};
				const gone = () => invalid("args", "wizards: this record is gone");

				return {
					revision: () => self.derive([revisions], ([of]) => Object.values(of).reduce((sum, one) => sum + one, 0)),
					record: (_args, ctx) =>
						on(ctx, async (id, records, call) => {
							const page = await records.record(call, entity, id);
							if (page === null) return null;
							const children = page.children.filter((one) => one.part && !app.entities[one.entity]?.internal);
							// A change of this record can have been one with others'.
							return { ...page, children, history: [] };
						}),
					drawn: (_args, ctx) => on(ctx, (id, records, call) => records.document(call, entity, id)),
					pdf: async (_args, ctx) => {
						const drawn = await on(ctx, (id, records, call) => records.document(call, entity, id));
						if (drawn === null) throw gone();
						return { name: `${drawn.name}.pdf`, base64: (await printed(drawn, ctx)).toString("base64") };
					},
					change: async ({ set, was }, ctx) => {
						const done = await on(ctx, (id, records, call) =>
							records.change(call, [{ entity, id, set, ...(was === undefined ? {} : { was }) }]),
						);
						if (done === null) throw gone();
						return null;
					},
				};
			},
		});
	};
	return { Singles, serve };
}
