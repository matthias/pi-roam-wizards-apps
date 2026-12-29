// How the apps an organization wants get into this Pi. Only the Pi's owner can hold `ControlPlugins`, so only the owner is
// offered to install.

import { type Context, type PluginName, switchedOff } from "@earendil-works/pi-roam/v1";
import type { ControlPlugins } from "@earendil-works/pi-roam/v1/control";
import type { Held } from "@earendil-works/pi-roam/v1/web";
import { APPS } from "./all.ts";
import { packageName } from "./packages.ts";

export const INSTALLED = ["plugins", "sources"] as const;
export type Control = Pick<Held<typeof ControlPlugins, typeof INSTALLED>, "plain" | "data">;
type Calls = Control["plain"];

/** All apps in one package: together they share what each would otherwise bring along (`scripts/pack.ts`). */
const ALL_APPS = `npm:${packageName("apps")}`;
/** The plugins that run and write wizards. They are packages from a repository of their own, the studio under another licence. */
export const WIZARDS = ["runner", "studio"] as const;
/** Whether Setup offers the wizards. Turn it on once their packages are on npm: before that, installing them fails. */
export const OFFERS_WIZARDS: boolean = false;
/** The packages with one app. Setup itself stays: `apps` doesn't bring it. */
const ONE = new Set(
	APPS.map(({ app }) => app.name)
		.filter((name) => name !== "setup")
		.map((name) => `npm:${packageName(name)}`),
);

/** Has the apps `wanted` run in this Pi; those that do already are left as they are. */
export async function install({ plain, data }: Control, wanted: readonly string[], context: Context): Promise<void> {
	const { missing, off } = lacking({ data }, wanted);
	if (missing.length === 0) return;
	if (missing.every((name) => off.has(name))) return turnOn(plain, missing, context);

	// Apps that were installed one by one: the package brings them too, and Pi takes each only once. What was written
	// in them belongs to the app and not to its package, so it stays.
	const single = data.sources.rows.filter(({ source }) => ONE.has(source));
	for (const { source } of single) await plain.removeSource({ source }, context);
	try {
		await add(plain, ALL_APPS, context);
	} catch (error) {
		for (const { source } of single) await add(plain, source, context);
		throw error;
	}
	// A new plugin is on; one that was turned off stays off, wherever it comes from.
	await turnOn(
		plain,
		missing.filter((name) => off.has(name)),
		context,
	);
}

/** Those of `names` that aren't on in this Pi, and among them those that are only turned off. */
function lacking({ data }: Pick<Control, "data">, names: readonly string[]) {
	const on = new Set<string>();
	const off = new Set<string>();
	for (const { manifest, switch: current } of data.plugins.rows)
		if (manifest !== null && current !== null) (switchedOff(current) ? off : on).add(manifest.name);
	const missing = names.map((name) => `wizards.${name}` as PluginName).filter((name) => !on.has(name));
	return { missing, off };
}

/** The wizards aren't all on in this Pi. */
export const lacksWizards = (control: Pick<Control, "data">) => lacking(control, WIZARDS).missing.length > 0;

/** Has the wizards run in this Pi. The studio needs the runner, which comes first. */
export async function installWizards(control: Control, context: Context): Promise<void> {
	const { missing, off } = lacking(control, WIZARDS);
	for (const name of WIZARDS) {
		const plugin = `wizards.${name}` as PluginName;
		if (!missing.includes(plugin)) continue;
		if (off.has(plugin)) await turnOn(control.plain, [plugin], context);
		else await add(control.plain, `npm:${packageName(name)}`, context);
	}
}

/** Themes comes from its own repository on GitHub, so it needs git and no npm. */
export const THEMES = "git:github.com/matthias/pi-roam-wizards-themes";

/** Themes isn't on in this Pi, wherever it would be from. */
export const lacksThemes = (control: Pick<Control, "data">) => lacking(control, ["themes"]).missing.length > 0;

/** Has Themes run in this Pi; one that is there already is left as it is. */
export async function installThemes(control: Control, context: Context): Promise<void> {
	const { missing, off } = lacking(control, ["themes"]);
	if (missing.length === 0) return;
	if (off.size > 0) return turnOn(control.plain, missing, context);
	try {
		await add(control.plain, THEMES, context);
	} catch (error) {
		throw new Error(`Themes: ${error instanceof Error ? error.message : String(error)}`);
	}
}

async function add(plain: Calls, source: string, context: Context): Promise<void> {
	const found = await plain.lookUp({ source }, context);
	if (found.kind === "listed") return;
	if (found.kind !== "ready") throw new Error(found.why);
	const answer = await plain.install({ ticket: found.ticket, turnOn: [] }, context);
	if (answer.kind === "refused" || answer.kind === "failed") throw new Error(answer.why);
	if (answer.kind === "listed") return;
	const { outcome, rollout } = answer;
	if (outcome.kind === "refused" || outcome.kind === "failed" || outcome.kind === "pending")
		throw new Error(outcome.why);
	if (rollout.kind === "owed") throw new Error(rollout.why);
}

async function turnOn(plain: Calls, names: readonly PluginName[], context: Context): Promise<void> {
	if (names.length === 0) return;
	const answer = await plain.switch({ plugins: [...names], on: true }, context);
	if (answer.kind === "refused") throw new Error(`${names.join(", ")}: ${answer.refusals.map(({ kind }) => kind)}`);
	if (answer.kind === "owed") throw new Error(answer.why);
}
