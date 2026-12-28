// Themes as it lies on its own branch: no package.json, so no npm, and nothing asked for that isn't there.

import assert from "node:assert/strict";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { testServer } from "@earendil-works/pi-roam/v1/testing";
import { writeThemes } from "../scripts/themes-branch.ts";

it("loads alone, without npm", async () => {
	const to = `${import.meta.dirname}/../.data/themes-branch`;
	rmSync(to, { recursive: true, force: true });
	writeThemes(to);
	assert.equal(existsSync(`${to}/package.json`), false);
	const licenses = readdirSync(to, { recursive: true, encoding: "utf8" }).filter((file) => file.includes("LICENSE"));
	assert.equal(licenses.length, 8);
	const t = await testServer({ plugins: [to] }, context);
	await t.close(context);
});
