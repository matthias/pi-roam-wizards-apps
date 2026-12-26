import { defineFacet } from "@earendil-works/pi-roam/v1";
import { AutoAwesomeIcon } from "@earendil-works/pi-roam/v1/web";
import { appWeb } from "../../kit/web.tsx";
import { SetupPages } from "../../ui/apps/setup/index.tsx";
import { parts as contacts } from "../contacts/contract.ts";
import { parts as knowledge } from "../knowledge/contract.ts";
import { parts as organization } from "../organization/contract.ts";
import { parts } from "./contract.ts";
import { organizationWeb } from "./organization-web.tsx";

const app = appWeb(parts, {
	icon: AutoAwesomeIcon,
	start: "/mdl/setup",
	pages: SetupPages,
	beside: [organization, contacts, knowledge],
});

export default defineFacet((host, self) => {
	app.setup(host, self);
	organizationWeb(self);
});
