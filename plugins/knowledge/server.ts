import { appServer } from "../../kit/server.ts";
import { tableOrText } from "../../kit/tables-in.ts";
import { parts } from "./contract.ts";
import { knowledgePlugin } from "./plugin.ts";
import { fetches, refreshDue } from "./reading.ts";

export default appServer(knowledgePlugin, parts, { textOf: tableOrText, fetches, minutely: refreshDue });
