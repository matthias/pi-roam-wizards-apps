// The states a task goes through, the same for a person and an agent.

import { type StoredRow, type Words, words } from "../kit/define.ts";

export const STATES = {
	todo: { label: words("Planned", "Geplant"), color: "slate" },
	in_progress: { label: words("Working", "In Arbeit"), color: "blue" },
	request: { label: words("Waiting for you", "Wartet auf dich"), color: "orange" },
	done: { label: words("Done", "Erledigt"), color: "green" },
	cancelled: { label: words("Cancelled", "Abgebrochen"), color: "zinc" },
} as const satisfies Readonly<Record<string, { readonly label: Words; readonly color: string }>>;

export type TaskState = keyof typeof STATES;

export const isState = (status: unknown): status is TaskState => typeof status === "string" && status in STATES;

/** A task in one of these needs nobody any more. */
export const CLOSED: ReadonlySet<string> = new Set<TaskState>(["done", "cancelled"]);

/** What a state from before is now: once there were more, and an organization had its own. */
export function stateOf({ status, completed_at }: StoredRow): TaskState {
	if (isState(status)) return status;
	if (status === "in_review" || status === "blocked") return "request";
	return completed_at ? "done" : "todo";
}

export type ChatNow = {
	readonly run: "idle" | "busy" | "failed" | "stopped";
	readonly answered: boolean;
};

/**
 * The state of a task an agent has, from its chat (`undefined`: gone). An agent that stopped without saying "done" waits
 * for somebody. A task put back to "Planned", or closed, stays so.
 */
export function stateFrom(status: TaskState, chat: ChatNow | undefined): TaskState {
	if (status !== "in_progress" && status !== "request") return status;
	if (chat === undefined) return "request";
	if (chat.run === "busy") return "in_progress";
	// Just started: its first message is on the way.
	return chat.run === "idle" && !chat.answered ? status : "request";
}
