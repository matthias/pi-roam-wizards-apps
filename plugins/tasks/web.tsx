import { TaskAltIcon } from "@earendil-works/pi-roam/v1/web";
import { appWeb } from "../../kit/web.tsx";
import { TaskPages } from "../../ui/apps/tasks/index.tsx";
import { parts } from "./contract.ts";

export default appWeb(parts, {
	icon: TaskAltIcon,
	start: "/mdl/tasks",
	settings: "/mdl/tasks/settings",
	pages: TaskPages,
});
