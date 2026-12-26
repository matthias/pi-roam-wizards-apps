import { MenuBookIcon } from "@earendil-works/pi-roam/v1/web";
import { appWeb } from "../../kit/web.tsx";
import { KnowledgePages } from "../../ui/apps/knowledge/index.tsx";
import { parts } from "./contract.ts";

export default appWeb(parts, {
	icon: MenuBookIcon,
	start: "/mdl/knowledge",
	pages: KnowledgePages,
	folders: true,
});
