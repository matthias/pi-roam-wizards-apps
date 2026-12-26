import { STATUSES, statusesOf } from "../../../logic/tasks.ts";
import type { TaskStatusDefinition } from "./src/schema/types.ts";

/** These can't be removed: the app itself writes or reads them. */
export const TASK_STATUS_IDS_NON_DELETABLE = new Set(STATUSES.filter(({ locked }) => locked).map(({ id }) => id));

export const BUILTIN_TASK_STATUS_DEFINITIONS = statusesOf(null, "en") as TaskStatusDefinition[];

export const BUILTIN_TASK_STATUS_IDS = new Set(STATUSES.map(({ id }) => id));
