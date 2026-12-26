// The tile beside Coding on Pi's Home. A new Pi's sidebar is behind Coding, which first asks for a model provider, so
// this is the way in that needs none.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { Apps, homePath, useMessageText, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { type HomeTileProps, homePart, type PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";
import { useLayoutEffect } from "react";
import { ORGANIZATION_START } from "../../kit/start.ts";
import { homePlugin } from "./plugin.ts";

/** A house on the pixel grid of Pi's Home. */
const HOUSE: PixelGlyph = {
	columns: 5,
	cells: [
		[0, 2, "coral"],
		[1, 1, "coral"],
		[1, 3, "coral"],
		[2, 0, "blue"],
		[2, 2, "yellow"],
		[2, 4, "blue"],
		[3, 0, "blue"],
		[3, 4, "blue"],
		[4, 0, "blue"],
		[4, 1, "blue"],
		[4, 3, "blue"],
		[4, 4, "blue"],
	],
};

/** The page an app of ours starts with. */
const START = /^wizards\.[a-z]+\.start$/;

/** Leads to the organization where its page is installed, else to the first of our apps. */
function Tile({ onTile }: HomeTileProps) {
	const apps = [...(useRegistry(Apps)?.byId.values() ?? [])].map(({ value }) => value);
	const app = apps.find(({ id }) => id === ORGANIZATION_START) ?? apps.find(({ id }) => START.test(id));
	const text = useMessageText();
	const title = app === undefined ? "" : text(app.title);
	const id = app?.id;
	useLayoutEffect(() => {
		onTile(id === undefined ? null : { title, glyph: HOUSE, path: homePath([], id) });
	}, [onTile, id, title]);
	return null;
}

export default defineFacet((_host, self) => {
	homePart(self, { slot: "tile", part: homePlugin.id("tile"), component: Tile });
});
