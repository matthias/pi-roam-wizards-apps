import { HomeIcon } from "@earendil-works/pi-roam/v1/web";
import { appWeb } from "../../kit/web.tsx";
import { OrganizationPages } from "../../ui/apps/organization/index.tsx";
import { parts as knowledge } from "../knowledge/contract.ts";
import { parts as setup } from "../setup/contract.ts";
import { parts } from "./contract.ts";

export default appWeb(parts, {
	icon: HomeIcon,
	start: "/mdl/organization",
	pages: OrganizationPages,
	beside: [setup, knowledge],
});
