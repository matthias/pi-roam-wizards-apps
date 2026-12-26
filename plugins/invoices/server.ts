import { appServer } from "../../kit/server.ts";
import { parts } from "./contract.ts";
import { invoicesPlugin } from "./plugin.ts";

export default appServer(invoicesPlugin, parts);
