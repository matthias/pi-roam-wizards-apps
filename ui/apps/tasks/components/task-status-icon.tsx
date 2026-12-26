import { CheckCircle2, Circle, CircleDot, HelpCircle } from "lucide-react";
import { cn } from "../../../ui-core/utils.ts";
import type { TaskStatusDefinition } from "../src/schema/types.ts";

/** By a task's state; one with another state is open. */
const ICONS = {
	in_progress: { icon: CircleDot, tone: "text-blue-600 dark:text-blue-400" },
	request: { icon: HelpCircle, tone: "text-orange-600 dark:text-orange-300" },
	done: { icon: CheckCircle2, tone: "text-emerald-600 dark:text-emerald-400" },
} as const;
const OPEN = { icon: Circle, tone: "text-slate-400" } as const;

/** The state of a task as a round icon, the same in every list. */
export function TaskStatusIcon({ status, small }: { readonly status: TaskStatusDefinition; readonly small?: boolean }) {
	const { icon: Icon, tone } = ICONS[status.id as keyof typeof ICONS] ?? OPEN;
	return <Icon className={cn("shrink-0", small ? "size-4" : "size-[18px]", tone)} />;
}
