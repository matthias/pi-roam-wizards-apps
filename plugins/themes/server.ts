import { defineFacet } from "@earendil-works/pi-roam/v1";
import { PageHeadScripts } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { HEAD_SCRIPT } from "./head.ts";
import { Look, Style } from "./preference.ts";

export default defineFacet((_host, self) => {
	self.contribute(Preferences, [Look, Style]);
	self.contribute(PageHeadScripts, { source: HEAD_SCRIPT, when: "always" });
});
