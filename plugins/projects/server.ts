import { appServer } from "../../kit/server.ts";
import { parts } from "./contract.ts";
import { followPiProjects } from "./pi-projects.ts";
import { projectsPlugin } from "./plugin.ts";

export default appServer(projectsPlugin, parts, { also: followPiProjects });
