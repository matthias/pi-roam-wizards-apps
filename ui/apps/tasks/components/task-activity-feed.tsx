import { Bot } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { tasksApp } from "../../../../plugins/tasks/app.ts";
import { language, useTranslation } from "../../../platform/i18n.ts";
import { Avatar, AvatarFallback } from "../../../ui-core/components/ui/avatar.tsx";
import { Badge } from "../../../ui-core/components/ui/badge.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { AGENT } from "../lib/agent.ts";
import { type ActivityActor, activityActor, truncateCommentPreview } from "../lib/format-activity.ts";
import { formatActivityTimeLabel } from "../lib/format-activity-time.ts";
import { formatAgentTypeKey } from "../lib/format-assignee.ts";
import { TASK_STATUS_FILLS } from "../lib/task-status-styles.ts";
import type { AssigneeProfiles } from "../people.ts";
import type { TaskActivity, TaskStatusDefinition } from "../src/schema/types.ts";
import { TaskStatusBadge } from "./task-status-badge.tsx";

/** Avatar uses `size-7`; row text/pills share this cross-axis rhythm for optical alignment. */
const ACTIVITY_ROW_SHELL_CLASS = "flex gap-2.5 @min-[26rem]:items-center items-start";
const ACTIVITY_ROW_WIDE_CLASS =
	"@min-[26rem]:flex hidden @min-[26rem]:min-h-7 @min-[26rem]:min-w-0 @min-[26rem]:flex-wrap @min-[26rem]:items-center @min-[26rem]:gap-x-1.5 @min-[26rem]:gap-y-1";
const ACTIVITY_ROW_NAME_CLASS =
	"inline-flex min-h-7 shrink-0 items-center font-semibold text-foreground text-sm leading-none";
const ACTIVITY_ROW_TEXT_CLASS = "inline-flex min-h-7 shrink-0 items-center text-muted-foreground text-sm leading-none";
const ACTIVITY_ROW_TIME_CLASS =
	"ml-auto inline-flex min-h-7 shrink-0 items-center text-muted-foreground text-xs leading-none";

interface TaskActivityListProps {
	activity: TaskActivity[];
	assigneeProfiles?: AssigneeProfiles;
	statusDefinitions?: TaskStatusDefinition[];
}

function ActivityStatusInline({ status, definitions }: { definitions: TaskStatusDefinition[]; status: string }) {
	return <TaskStatusBadge compact definitions={definitions} status={status} />;
}

export function ActivityActorAvatar({ actor }: { actor: ActivityActor }) {
	const fillClass = TASK_STATUS_FILLS[actor.colorKey];

	return (
		<Avatar className="size-7" size="sm">
			<AvatarFallback className={cn("text-white text-xxs", actor.kind === "agent" ? "bg-violet-500" : fillClass)}>
				{actor.kind === "agent" ? <Bot aria-hidden className="size-3.5" /> : actor.initials}
			</AvatarFallback>
		</Avatar>
	);
}

function ActivityCommentLine({ actionLabel, preview }: { actionLabel: string; preview?: string }) {
	const trimmedPreview = preview?.trim();
	const snippet = trimmedPreview ? truncateCommentPreview(trimmedPreview) : null;

	return (
		<span className={cn("flex min-h-7 min-w-0 items-center gap-x-1.5 text-muted-foreground text-sm leading-none")}>
			<span className="inline-flex shrink-0 items-center">{actionLabel}</span>
			{snippet ? (
				<span className="inline-flex min-w-0 items-center truncate text-foreground/70" title={trimmedPreview}>
					{snippet}
				</span>
			) : null}
		</span>
	);
}

/** What one line of the activity says after the name. */
function useActivityLine(
	item: TaskActivity,
	definitions: TaskStatusDefinition[],
	assigneeProfiles: AssigneeProfiles | undefined,
): ReactNode {
	const { t } = useTranslation("tasks");
	if (item.event === "comment")
		return <ActivityCommentLine actionLabel={t("detail.activityActorCommentAdded")} preview={item.content} />;
	if (item.event === "status" && item.from && item.to)
		return (
			<div className="flex min-h-7 min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
				<span className={ACTIVITY_ROW_TEXT_CLASS}>{t("detail.activityActorStatusChangedPrefix")}</span>
				<ActivityStatusInline definitions={definitions} status={item.from} />
				<span className={ACTIVITY_ROW_TEXT_CLASS}>{t("detail.activityActorStatusChangedMiddle")}</span>
				<ActivityStatusInline definitions={definitions} status={item.to} />
			</div>
		);
	const text =
		item.event === "made"
			? t("detail.activityMade")
			: item.event === "assignee"
				? item.to
					? t("detail.activityAssigned", {
							to:
								item.to === AGENT
									? formatAgentTypeKey(AGENT)
									: (assigneeProfiles?.get(item.to)?.full_name ?? "…"),
						})
					: t("detail.activityUnassigned")
				: t("detail.activityChanged", {
						fields: item.fields
							.map((field) => tasksApp.entities.task!.fields[field]?.label[language()] ?? field)
							.join(", "),
					});
	return <span className={cn(ACTIVITY_ROW_TEXT_CLASS, "shrink")}>{text}</span>;
}

function TaskActivityRow({
	item,
	assigneeProfiles,
	statusDefinitions,
}: {
	assigneeProfiles?: AssigneeProfiles;
	item: TaskActivity;
	statusDefinitions: TaskStatusDefinition[];
}) {
	const { t } = useTranslation("tasks");
	const actor = activityActor(item);
	const line = useActivityLine(item, statusDefinitions, assigneeProfiles);
	const time = (className: string) => (
		<time className={className} dateTime={item.created_at} title={new Date(item.created_at).toLocaleString()}>
			{formatActivityTimeLabel(item.created_at, t)}
		</time>
	);

	return (
		<li className="@container ui-card-raised px-3 py-2.5">
			<div className={ACTIVITY_ROW_SHELL_CLASS}>
				<ActivityActorAvatar actor={actor} />
				<div className="min-w-0 flex-1">
					<div className={ACTIVITY_ROW_WIDE_CLASS}>
						<span className={ACTIVITY_ROW_NAME_CLASS}>{actor.label}</span>
						{actor.kind === "agent" && actor.label !== "Agent" ? (
							<Badge
								className="inline-flex min-h-7 shrink-0 items-center font-normal text-xxs leading-none"
								variant="secondary"
							>
								{t("detail.activityAgentBadge")}
							</Badge>
						) : null}
						<div className="min-w-0 flex-1">{line}</div>
						{time(ACTIVITY_ROW_TIME_CLASS)}
					</div>
					<div className="@min-[26rem]:hidden space-y-1">
						<div className="flex items-start justify-between gap-2">
							<span className="font-semibold text-foreground text-sm leading-snug">{actor.label}</span>
							{time("shrink-0 text-muted-foreground text-xs")}
						</div>
						{line}
					</div>
				</div>
			</div>
		</li>
	);
}

export function TaskActivityList({ activity, assigneeProfiles, statusDefinitions = [] }: TaskActivityListProps) {
	const { t } = useTranslation("tasks");
	// Oldest first, as the comments beside it.
	const ordered = useMemo(() => [...activity].sort((a, b) => a.created_at.localeCompare(b.created_at)), [activity]);
	if (ordered.length === 0) return <p className="text-muted-foreground text-sm">{t("detail.noActivity")}</p>;
	return (
		<ul className="space-y-2">
			{ordered.map((item) => (
				<TaskActivityRow
					assigneeProfiles={assigneeProfiles}
					item={item}
					key={item.id}
					statusDefinitions={statusDefinitions}
				/>
			))}
		</ul>
	);
}
