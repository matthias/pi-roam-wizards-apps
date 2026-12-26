import { appServer } from "../../kit/server.ts";
import { parts } from "./contract.ts";
import { organizationPlugin } from "./plugin.ts";

export default appServer(organizationPlugin, parts);
