import { appServer } from "../../kit/server.ts";
import { parts } from "./contract.ts";
import { offersPlugin } from "./plugin.ts";

export default appServer(offersPlugin, parts);
