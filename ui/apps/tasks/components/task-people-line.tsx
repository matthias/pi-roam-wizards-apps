import { Bot, MessageSquare, User } from "lucide-react";
import { useMemo, useState } from "react";
import { CLOSED } from "../../../../logic/tasks.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { Avatar, AvatarFallback } from "../../../ui-core/components/ui/avatar.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../../ui-core/components/ui/popover.tsx";
import { useGiveToAgent } from "../hand-over.ts";
import { AGENT_OPTIONS } from "../lib/agent.ts";
import { resolveTaskAssigneeLabel } from "../lib/format-assignee.ts";
import { buildAssigneeProfileMap, type TeamMemberCatalogRow } from "../people.ts";
import type { Task } from "../src/schema/types.ts";
import { pillClass } from "./new-task-selectors.tsx";
import {
	getInitials,
	resolvePrimaryAssigneeProfile,
	type TaskAssigneeValue,
	UnifiedAssigneeSelector,
} from "./task-assignee-picker.tsx";

interface TaskPeopleLineProps {
	assigneeProfiles?: Map<string, { full_name: string; id: string }>;
	catalog: TeamMemberCatalogRow[];
	disabled?: boolean;
	onChange: (value: TaskAssigneeValue) => void;
	task: Task;
}

/** Who has the task, a person or an agent, with the way into the agent's chat. */
export function TaskPeopleLine({
	task,
	onChange,
	catalog,
	disabled,
	assigneeProfiles: assigneeProfilesProp,
}: TaskPeopleLineProps) {
	const { t } = useTranslation("tasks");
	const { give, giving, open } = useGiveToAgent();
	const [assigneeOpen, setAssigneeOpen] = useState(false);
	const assigneeProfiles = useMemo(
		() => assigneeProfilesProp ?? buildAssigneeProfileMap(catalog),
		[assigneeProfilesProp, catalog],
	);
	const { primary_assignee_agent_type_key, primary_assignee_kind, primary_assignee_user_id } = task;
	const value = { primary_assignee_agent_type_key, primary_assignee_kind, primary_assignee_user_id };
	const primaryProfile = resolvePrimaryAssigneeProfile(value, assigneeProfiles);
	const triggerClassName = `${pillClass} max-w-full disabled:cursor-default disabled:opacity-60`;
	const { chat } = task;

	return (
		<div className="flex flex-wrap items-center gap-1.5 px-1 text-xs">
			<Popover modal={false} onOpenChange={setAssigneeOpen} open={assigneeOpen}>
				<PopoverTrigger asChild>
					<button className={triggerClassName} disabled={disabled || giving} type="button">
						{primary_assignee_kind === "agent" ? (
							<Bot className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
						) : primaryProfile ? (
							<Avatar className="h-4 w-4 shrink-0">
								<AvatarFallback className="bg-primary text-[8px] text-primary-foreground">
									{getInitials(primaryProfile.full_name)}
								</AvatarFallback>
							</Avatar>
						) : (
							<User className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
						)}
						<span className="max-w-48 truncate text-foreground">
							{primary_assignee_kind === "none"
								? t("form.assigneeNone")
								: resolveTaskAssigneeLabel(value, assigneeProfiles)}
						</span>
					</button>
				</PopoverTrigger>
				<PopoverContent align="start" className="w-72 p-0">
					<UnifiedAssigneeSelector
						agentOptions={give ? AGENT_OPTIONS : []}
						catalog={catalog}
						onChange={(next) => {
							if (next.primary_assignee_kind !== "agent") onChange(next);
							else if (chat === null) void give?.(task);
						}}
						onSelect={() => setAssigneeOpen(false)}
						showAgentDispatchHint
						value={value}
					/>
				</PopoverContent>
			</Popover>

			{chat !== null && open ? (
				<button className={triggerClassName} onClick={() => open({ id: chat, name: task.title })} type="button">
					<MessageSquare className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
					<span className="text-foreground">{t("agent.open")}</span>
				</button>
			) : null}
			{!disabled && give && !CLOSED.has(task.status) ? (
				<button className={triggerClassName} disabled={giving} onClick={() => void give(task)} type="button">
					<Bot className="h-3.5 w-3.5 shrink-0 text-primary" />
					<span className="text-foreground">{t(chat === null ? "agent.give" : "agent.giveOther")}</span>
				</button>
			) : null}
		</div>
	);
}
