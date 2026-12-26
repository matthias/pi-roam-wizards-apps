import { Project } from "@earendil-works/pi-roam/v1/coding";
import { FolderIcon } from "@earendil-works/pi-roam/v1/web";
import { appWeb } from "../../kit/web.tsx";
import { ProjectPages } from "../../ui/apps/projects/index.tsx";
import { parts as contacts } from "../contacts/contract.ts";
import { parts as tasks } from "../tasks/contract.ts";
import { OverviewView, parts } from "./contract.ts";
import { PiProjectsHere, StartChat } from "./pi-projects-web.tsx";

export default appWeb(parts, {
	icon: FolderIcon,
	start: "/mdl/projects",
	pages: ProjectPages,
	around: PiProjectsHere,
	inPlaces: { view: OverviewView, kinds: [Project], address: (place) => `/mdl/projects/in/${place}`, foot: StartChat },
	beside: [contacts, tasks],
});
