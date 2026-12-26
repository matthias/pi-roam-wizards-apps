import { FolderIcon } from "@earendil-works/pi-roam/v1/web";
import { appWeb } from "../../kit/web.tsx";
import { ProjectPages } from "../../ui/apps/projects/index.tsx";
import { parts as contacts } from "../contacts/contract.ts";
import { parts as tasks } from "../tasks/contract.ts";
import { parts } from "./contract.ts";

export default appWeb(parts, {
	icon: FolderIcon,
	start: "/mdl/projects",
	pages: ProjectPages,
	beside: [contacts, tasks],
});
