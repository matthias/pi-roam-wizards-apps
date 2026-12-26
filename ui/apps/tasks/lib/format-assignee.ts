import type { AssigneeProfiles } from "../people.ts";
import type { Task } from "../src/schema/types.ts";
import { AGENT_OPTIONS } from "./agent.ts";

export const formatAgentTypeKey = (key: string): string =>
	AGENT_OPTIONS.find(({ value }) => value === key)?.label ?? key;

export function resolveTaskAssigneeLabel(
	task: Pick<Task, "primary_assignee_agent_type_key" | "primary_assignee_kind" | "primary_assignee_user_id">,
	assigneeProfiles?: AssigneeProfiles,
): string {
	const { primary_assignee_kind: kind, primary_assignee_agent_type_key: key, primary_assignee_user_id: id } = task;
	if (kind === "agent") return key ? formatAgentTypeKey(key) : "—";
	return (id && assigneeProfiles?.get(id)?.full_name) || "—";
}
