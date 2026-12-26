import { appServer } from "../../kit/server.ts";
import { parts } from "./contract.ts";
import { contactsPlugin } from "./plugin.ts";

export default appServer(contactsPlugin, parts);
