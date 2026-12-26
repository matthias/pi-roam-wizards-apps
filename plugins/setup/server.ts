import { defineFacet } from "@earendil-works/pi-roam/v1";
import { fetchPublic } from "../../kit/net.ts";
import { appServer } from "../../kit/server.ts";
import { tableOrText } from "../../kit/tables-in.ts";
import { readSite } from "../../logic/site/read.ts";
import { serveApps } from "./apps.ts";
import { parts } from "./contract.ts";
import { serveFirst } from "./first.ts";
import { setupPlugin } from "./plugin.ts";

const app = appServer(setupPlugin, parts, {
	textOf: tableOrText,
	fetches: {
		read_site: async ({ address }) => {
			try {
				return { site: await readSite(String(address), fetchPublic) };
			} catch (error) {
				// Told with the write, which refuses it in words for the person.
				return { failed: error instanceof Error ? error.message : String(error) };
			}
		},
	},
});

export default defineFacet((host, self) => {
	app.setup(host, self);
	serveApps(host);
	serveFirst(host);
});
