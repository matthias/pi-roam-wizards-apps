import { appServer } from "../../kit/server.ts";
import { parts } from "./contract.ts";
import { timePlugin } from "./plugin.ts";

export default appServer(timePlugin, parts);
