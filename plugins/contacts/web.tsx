import { GroupIcon } from "@earendil-works/pi-roam/v1/web";
import { appWeb } from "../../kit/web.tsx";
import { ContactPages } from "../../ui/apps/contacts/index.tsx";
import { parts } from "./contract.ts";

export default appWeb(parts, {
	icon: GroupIcon,
	start: "/mdl/contacts",
	settings: "/mdl/contacts/settings",
	pages: ContactPages,
});
