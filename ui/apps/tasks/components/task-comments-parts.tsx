import { ArrowDown } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { showsRecord } from "../../../platform/point.ts";
import { Badge } from "../../../ui-core/components/ui/badge.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Textarea } from "../../../ui-core/components/ui/textarea.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { AnimatedSendIcon } from "../../../ui-icons/animated/icons/animated-send-icon.tsx";
import { commentActor } from "../lib/format-activity.ts";
import { formatActivityTimeLabel } from "../lib/format-activity-time.ts";
import type { TaskComment } from "../src/schema/types.ts";
import { CommentText } from "./comment-text.tsx";
import { ActivityActorAvatar } from "./task-activity-feed.tsx";

/** Room for card shadows inside padded regions. */
export const FEED_SCROLL_PAD_CLASS = "-mx-1.5 px-1.5 py-1";

function TaskCommentItem({ comment }: { comment: TaskComment }) {
	const { t } = useTranslation("tasks");
	const actor = commentActor(comment);
	const agent = comment.author_kind === "agent";
	return (
		<li className={agent ? "ui-card-raised px-3 py-2.5" : "py-2"} {...showsRecord("comment", comment.id)}>
			<div className="flex min-w-0 items-start gap-2.5">
				<ActivityActorAvatar actor={actor} />
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
						<span className="font-semibold text-foreground text-sm leading-snug">{actor.label}</span>
						{agent && actor.label !== "Agent" ? (
							<Badge className="font-normal text-xxs" variant="secondary">
								{t("detail.activityAgentBadge")}
							</Badge>
						) : null}
						<time
							className="text-muted-foreground text-xs"
							dateTime={comment.created_at}
							title={new Date(comment.created_at).toLocaleString()}
						>
							{formatActivityTimeLabel(comment.created_at, t)}
						</time>
					</div>
					<CommentText text={comment.content} />
				</div>
			</div>
		</li>
	);
}

export function TaskCommentsList({ comments }: { comments: TaskComment[] }) {
	const { t } = useTranslation("tasks");
	const endRef = useRef<HTMLDivElement>(null);
	const [showJump, setShowJump] = useState(false);
	const sorted = useMemo(() => [...comments].sort((a, b) => a.created_at.localeCompare(b.created_at)), [comments]);

	const scrollToLatest = useCallback(() => {
		endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
	}, []);

	useEffect(() => {
		const end = endRef.current;
		if (!end || sorted.length === 0) return;
		const observer = new IntersectionObserver(([entry]) => setShowJump(!entry!.isIntersecting));
		observer.observe(end);
		return () => observer.disconnect();
	}, [sorted.length]);

	const before = useRef(sorted.length);
	useEffect(() => {
		if (sorted.length > before.current) scrollToLatest();
		before.current = sorted.length;
	}, [sorted.length, scrollToLatest]);

	return (
		<div className="relative">
			{showJump ? (
				<div className="sticky top-1 z-10 flex justify-end pb-2">
					<Button
						className="h-6 gap-1 rounded-full px-2.5 text-xs shadow-sm"
						onClick={scrollToLatest}
						size="sm"
						variant="outline"
					>
						<ArrowDown className="size-3" />
						{t("detail.jumpToLatest")}
					</Button>
				</div>
			) : null}
			{sorted.length === 0 ? (
				<p className="py-6 text-center text-muted-foreground text-sm">{t("detail.noComments")}</p>
			) : (
				<ul className={cn("space-y-1", FEED_SCROLL_PAD_CLASS)}>
					{sorted.map((comment) => (
						<TaskCommentItem comment={comment} key={comment.id} />
					))}
				</ul>
			)}
			<div aria-hidden className="h-px w-full" ref={endRef} />
		</div>
	);
}

export function TaskCommentComposer({
	draft,
	onChange,
	onSend,
	posting,
}: {
	draft: string;
	onChange: (value: string) => void;
	onSend: () => void;
	posting: boolean;
}) {
	const { t } = useTranslation("tasks");
	const empty = draft.trim() === "";
	return (
		<div className="ui-card-raised flex items-end gap-1.5 rounded-2xl p-2 pl-3">
			<Textarea
				aria-label={t("detail.commentPlaceholder")}
				className="field-sizing-content max-h-32 min-h-8 flex-1 resize-none border-0 bg-transparent px-1 py-1.5 text-sm leading-5 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 dark:bg-transparent"
				onChange={(event) => onChange(event.target.value)}
				onKeyDown={(event) => {
					if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
					event.preventDefault();
					if (!(empty || posting)) onSend();
				}}
				placeholder={t("detail.commentPlaceholder")}
				rows={1}
				value={draft}
			/>
			<Button
				aria-label={t("detail.addComment")}
				className="size-8 shrink-0 rounded-full p-0 shadow-none"
				disabled={posting || empty}
				onClick={onSend}
				size="sm"
			>
				<AnimatedSendIcon play={posting ? "always" : "hover"} size="sm" />
			</Button>
		</div>
	);
}
