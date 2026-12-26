import { useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../ui-core/components/ui/tabs.tsx";
import { cn } from "../../../ui-core/utils.ts";
import type { AssigneeProfiles } from "../people.ts";
import type { TaskActivity, TaskDetail, TaskStatusDefinition } from "../src/schema/types.ts";
import { TaskActivityList } from "./task-activity-feed.tsx";
import { FEED_SCROLL_PAD_CLASS, TaskCommentComposer, TaskCommentsList } from "./task-comments-parts.tsx";

interface TaskCommentsActivityTabsProps {
	activity: TaskActivity[];
	assigneeProfiles: AssigneeProfiles;
	/** Not given: the person may read only. */
	onAddComment?: (content: string) => Promise<unknown>;
	posting: boolean;
	statusDefinitions: TaskStatusDefinition[];
	task: TaskDetail;
}

export function TaskCommentsActivityTabs({
	task,
	activity,
	onAddComment,
	posting,
	assigneeProfiles,
	statusDefinitions,
}: TaskCommentsActivityTabsProps) {
	const { t } = useTranslation("tasks");
	const [draft, setDraft] = useState("");
	// The draft stays when saving fails; the mutation says why.
	const send = () => {
		onAddComment?.(draft.trim()).then(
			() => setDraft(""),
			() => {},
		);
	};
	return (
		<Tabs defaultValue="comments">
			<div className="border-border border-b">
				<TabsList className="h-9 justify-start" variant="line">
					<TabsTrigger value="comments">{t("detail.comments")}</TabsTrigger>
					<TabsTrigger value="activity">{t("detail.activity")}</TabsTrigger>
				</TabsList>
			</div>
			<TabsContent className="mt-3" value="comments">
				<TaskCommentsList comments={task.comments} />
				{onAddComment ? (
					<div className="sticky bottom-0 bg-gradient-to-t from-ground via-ground/95 to-transparent pt-6 pb-3">
						<TaskCommentComposer draft={draft} onChange={setDraft} onSend={send} posting={posting} />
					</div>
				) : null}
			</TabsContent>
			<TabsContent className={cn("mt-3", FEED_SCROLL_PAD_CLASS)} value="activity">
				<TaskActivityList
					activity={activity}
					assigneeProfiles={assigneeProfiles}
					statusDefinitions={statusDefinitions}
				/>
			</TabsContent>
		</Tabs>
	);
}
