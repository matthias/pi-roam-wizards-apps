import { appServer } from "../../kit/server.ts";
import { followChats } from "./chats.ts";
import { parts } from "./contract.ts";
import { tasksPlugin } from "./plugin.ts";

export default appServer(tasksPlugin, parts, { also: followChats });
