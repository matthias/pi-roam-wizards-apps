// A plugin of ours from a repository of its own, as Themes is: both orders work, and Setup leaves it alone.

import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { ControlPlugins } from "@earendil-works/pi-roam/v1/control";
import { owner, testServer } from "@earendil-works/pi-roam/v1/testing";
import { type Control, install } from "../plugins/setup/install.ts";
import { registry } from "../scripts/registry.ts";

const APPS = "npm:@getwizards/pi-roam-apps";

it("goes with a plugin from elsewhere, whichever comes first", async (test) => {
	const themes = `${import.meta.dirname}/../.data/beside`;
	rmSync(themes, { recursive: true, force: true });
	mkdirSync(themes, { recursive: true });
	const manifest = { name: "wizards.themes", version: "0.1.0", title: "Themes", description: "Stands for Themes." };
	writeFileSync(`${themes}/plugin.json`, JSON.stringify(manifest));
	writeFileSync(
		`${themes}/server.ts`,
		'import { defineFacet } from "@earendil-works/pi-roam/v1";\nexport default defineFacet(() => {});\n',
	);
	const served = await registry();
	test.after(() => served.close());
	process.env.npm_config_registry = served.address;
	process.env.npm_config_prefer_online = "true";
	const t = await testServer({ plugins: [], bases: "installed" }, context);
	test.after(() => t.close(context));
	const plain = await (await t.client(await owner(t, context), context)).get(ControlPlugins, {}, context);
	const control = async () => {
		const [plugins, sources] = [
			await until(plain.plugins, () => true, context),
			await until(plain.sources, () => true, context),
		];
		return { plain, data: { plugins, sources } } as unknown as Control;
	};
	const add = async (source: string) => {
		const found = await plain.lookUp({ source }, context);
		assert.ok(found.kind === "ready", JSON.stringify(found));
		const answer = await plain.install({ ticket: found.ticket, turnOn: [] }, context);
		assert.ok(answer.kind === "installed" && answer.outcome.kind === "installed", JSON.stringify(answer));
	};
	/** Whether each plugin of ours is there once, and Themes and Contacts are among them. */
	const both = async (when: string) => {
		const { data } = await control();
		const names = data.plugins.rows.flatMap(({ manifest }) => (manifest === null ? [] : [manifest.name as string]));
		assert.equal(names.length, data.plugins.rows.length, `${when}: a plugin can't be read`);
		for (const name of ["wizards.themes", "wizards.contacts"])
			assert.equal(names.filter((one) => one === name).length, 1, `${when}: ${name}`);
		return data.sources.rows.map(({ source }) => source as string);
	};

	await add(themes);
	const before = (await control()).data.sources.rows.map(({ source }) => source as string);
	await install(await control(), ["contacts", "offers"], context);
	const after = await both("Themes first");
	assert.ok(after.includes(APPS));
	for (const source of before) assert.ok(after.includes(source), `${source} stays`);

	const own = after.find((source) => source.includes("beside"))!;
	await plain.removeSource({ source: own as never }, context);
	await add(themes);
	await both("the apps first");
});
