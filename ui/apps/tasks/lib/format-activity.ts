import { TASK_STATUS_COLOR_OPTIONS, type TaskStatusColor } from "../src/schema/task-status-colors.ts";
import type { Task, TaskActivity, TaskComment, TaskStatusDefinition } from "../src/schema/types.ts";

export interface ActivityActor {
	colorKey: TaskStatusColor;
	initials: string | null;
	kind: "agent" | "user";
	label: string;
}

export function getInitials(name: string): string {
	const words = name.trim().split(/\s+/).filter(Boolean);
	const letters = words.length > 1 ? [words[0]![0], words.at(-1)![0]] : [...(words[0] ?? "?")].slice(0, 2);
	return letters.join("").toUpperCase();
}

/** One colour per name, the same on every page. */
function colorOf(name: string): TaskStatusColor {
	let sum = 0;
	for (const letter of name) sum = (sum * 31 + letter.codePointAt(0)!) % 100_003;
	return TASK_STATUS_COLOR_OPTIONS[sum % TASK_STATUS_COLOR_OPTIONS.length]!;
}

export const actorOf = (name: string, kind: "person" | "agent"): ActivityActor =>
	kind === "agent"
		? { colorKey: "violet", initials: null, kind: "agent", label: name }
		: { colorKey: colorOf(name), initials: getInitials(name), kind: "user", label: name };

export const commentActor = (comment: TaskComment) => actorOf(comment.author, comment.author_kind);
export const activityActor = (item: TaskActivity) => actorOf(item.actor, item.actor_kind);

export const statusLabel = (status: string, definitions: readonly TaskStatusDefinition[]): string =>
	definitions.find(({ id }) => id === status)?.label ?? status;

const PREVIEW = 48;

/** One line of a comment for the activity; the whole of it is in the comments. */
export function truncateCommentPreview(content: string): string {
	const line = content
		.replace(/[*_`#>]+/g, "")
		.replace(/\s+/g, " ")
		.trim();
	return line.length <= PREVIEW ? line : `${line.slice(0, PREVIEW - 1).trimEnd()}…`;
}
