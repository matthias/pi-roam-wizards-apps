// Ask on an offer, in a real browser: the model's suggestions come while the person may already write, one press sends
// one, and Ask shows what they follow.

import { after, before, it } from "node:test";
import { DESKTOP } from "@earendil-works/pi-roam/v1/testing";
import { hands, saying } from "./hands.ts";
import { openWorld, sampleRecords, type World } from "./world.ts";

let world: World;
before(async () => {
	world = await openWorld(
		DESKTOP,
		"light",
		"owner",
		undefined,
		['["Bring it to 9,000 and say what is left out", "Group the positions into phases"]'],
		true,
	);
	await sampleRecords(world);
});
after(() => world?.close());

const { once, press, shows } = hands(() => world.page);
const open = () => world.page.open(world.path("offers"));

it("suggests on an offer, sends what is pressed, and shows what it follows", async () => {
	await open();
	await press("the offer", saying("td", "Neue Website"));
	await press("Ask", 'document.querySelector("[aria-label=Ask]")');
	const suggestion = saying("button", "Group the positions into phases");
	await press("the suggestion", suggestion);
	await once("sent", 'document.querySelector("[aria-label=Send]") === null');

	await open();
	await press("the offer", saying("td", "Neue Website"));
	await press("Ask", 'document.querySelector("[aria-label=Ask]")');
	await press("what they follow", `document.querySelector('[aria-label="What suggestions follow"]')`);
	await shows("Suggestions follow what you asked before.");
	const taken = `document.querySelector('[aria-label="Forget: Group the positions into phases"]')`;
	await shows("Suggestion you took");
	await press("Forget", taken);
	await once("forgotten", `${taken} === null`);
});
