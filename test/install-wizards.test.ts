// The wizards Setup brings beside the apps. They are packed in a repository of their own: `WIZARDS_PACKAGES` names
// the folder with their packages.

import assert from "node:assert/strict";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { ControlPlugins } from "@earendil-works/pi-roam/v1/control";
import { owner, testServer } from "@earendil-works/pi-roam/v1/testing";
import { type Control, installWizards, lacksWizards } from "../plugins/setup/install.ts";
import { registry } from "../scripts/registry.ts";

it("brings the wizards as two packages", { skip: process.env.WIZARDS_PACKAGES === undefined }, async (test) => {
	const served = await registry();
	test.after(() => served.close());
	process.env.npm_config_registry = served.address;
	process.env.npm_config_prefer_online = "true";
	const t = await testServer({ plugins: [], bases: "installed" }, context);
	test.after(() => t.close(context));
	const client = await t.client(await owner(t, context), context);
	const control = async () => {
		const plain = await client.get(ControlPlugins, {}, context);
		const [plugins, sources] = [
			await until(plain.plugins, () => true, context),
			await until(plain.sources, () => true, context),
		];
		return { plain, data: { plugins, sources } } as unknown as Control;
	};
	assert.ok(lacksWizards(await control()));
	await installWizards(await control(), context);
	const now = await control();
	assert.equal(lacksWizards(now), false);
	assert.deepEqual(
		now.data.plugins.rows.filter(({ manifest }) => manifest === null),
		[],
	);
	const { plain } = now;
	assert.equal((await plain.switch({ plugins: ["wizards.studio"], on: false }, context)).kind, "delivered");
	assert.ok(lacksWizards(await control()));
	await installWizards(await control(), context);
	assert.equal(lacksWizards(await control()), false);
});
