// Making a task: what, where it belongs, and who does it, a person or an agent.

import { Bot, ChevronDown, FolderKanban, Layers, Loader2, UserRound, Users, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Dialog, DialogContent } from "../../../ui-core/components/ui/dialog.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../../ui-core/components/ui/popover.tsx";
import { useGiveToAgent } from "../hand-over.ts";
import { AGENT } from "../lib/agent.ts";
import { memberOptions as memberOptionsOf, type TeamMemberCatalogRow } from "../people.ts";
import { type TitledItem, useProjectPhasesQuery, useProjectsMinimalQuery } from "../projects.ts";
import type { PrimaryAssigneeKind, TaskCreateInput, TaskStatusDefinition } from "../src/schema/types.ts";
import {
	AssigneeOptionSelectorContent,
	fieldRowClass,
	PhaseSelectorContent,
	ProjectSelectorContent,
	pillClass,
	SegmentedChoice,
	type SegmentOption,
	sectionLabelClass,
} from "./new-task-selectors.tsx";
import type { TaskAssigneeValue } from "./task-assignee-picker.tsx";

interface NewTaskDialogProps {
	defaultAgentTypeKey?: string | null;
	/** Phase preselected when `project` is set (e.g. "+" on a phase). */
	defaultPhaseId?: string | null;
	onOpenChange: (open: boolean) => void;
	onSubmit: (data: TaskCreateInput) => Promise<void>;
	open: boolean;
	/**
	 * Opened from inside a project: the task belongs to it, so the project pill
	 * is shown but not a picker. The phase stays pickable within it.
	 */
	project?: TitledItem | null;
	taskStatusDefinitions?: TaskStatusDefinition[];
	teamMembersCatalog?: TeamMemberCatalogRow[];
}

const EMPTY_ASSIGNEE: TaskAssigneeValue = {
	primary_assignee_agent_type_key: null,
	primary_assignee_kind: "none",
	primary_assignee_user_id: null,
};

/** The project pill when the project is fixed: same shape, not a button. */
const lockedPillClass = "inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs";

/** Title grows to a ceiling, then scrolls — the description just flexes. */
const TITLE_MAX_HEIGHT = 96;

export function NewTaskDialog({
	open,
	onOpenChange,
	onSubmit,
	defaultAgentTypeKey = null,
	defaultPhaseId = null,
	project = null,
	teamMembersCatalog = [],
}: NewTaskDialogProps) {
	const { t } = useTranslation("tasks");
	const agent = useGiveToAgent().give !== undefined;

	const [title, setTitle] = useState("");
	const [description, setDescription] = useState("");
	const [projectId, setProjectId] = useState<string | null>(null);
	const [phaseId, setPhaseId] = useState<string | null>(null);
	const [assignee, setAssignee] = useState<TaskAssigneeValue>(EMPTY_ASSIGNEE);
	const [submitting, setSubmitting] = useState(false);

	const [projectOpen, setProjectOpen] = useState(false);
	const [assigneeOpen, setAssigneeOpen] = useState(false);
	const [phaseOpen, setPhaseOpen] = useState(false);

	const titleRef = useRef<HTMLTextAreaElement>(null);
	const descriptionRef = useRef<HTMLTextAreaElement>(null);
	const [descriptionHasMore, setDescriptionHasMore] = useState(false);

	/**
	 * A scrollport that clips mid-line reads as a rendering bug, not as "there
	 * is more" — so the fade is driven by whether anything is actually below the
	 * fold, and disappears once you reach the end.
	 */
	const syncDescriptionFade = useCallback(() => {
		const el = descriptionRef.current;
		if (!el) {
			return;
		}
		const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
		setDescriptionHasMore(remaining > 2);
	}, []);

	useEffect(() => {
		if (open) {
			setTitle("");
			setDescription("");
			setProjectId(project?.id ?? null);
			setPhaseId(project ? defaultPhaseId : null);
			setAssignee(
				defaultAgentTypeKey
					? {
							...EMPTY_ASSIGNEE,
							primary_assignee_agent_type_key: defaultAgentTypeKey,
							primary_assignee_kind: "agent",
						}
					: EMPTY_ASSIGNEE,
			);
			setSubmitting(false);
			setDescriptionHasMore(false);
		}
	}, [defaultAgentTypeKey, defaultPhaseId, open, project]);

	// Data
	const projectsQuery = useProjectsMinimalQuery(open && !project);
	const projects = projectsQuery.data ?? [];
	const selectedProject = useMemo(
		() => project ?? projects.find((p) => p.id === projectId) ?? null,
		[project, projects, projectId],
	);

	const phasesQuery = useProjectPhasesQuery(projectId);
	const phases = phasesQuery.data ?? [];
	const selectedPhase = useMemo(() => phases.find((p) => p.id === phaseId) ?? null, [phases, phaseId]);

	const memberOptions = useMemo(() => memberOptionsOf(teamMembersCatalog), [teamMembersCatalog]);

	const kind = assignee.primary_assignee_kind;

	const defaultAgentKey = defaultAgentTypeKey ?? AGENT;

	const setKind = useCallback(
		(next: PrimaryAssigneeKind) => {
			setAssignee((prev) => ({
				...prev,
				primary_assignee_agent_type_key:
					next === "agent" ? (prev.primary_assignee_agent_type_key ?? defaultAgentKey) : null,
				primary_assignee_kind: next,
				primary_assignee_user_id: next === "user" ? prev.primary_assignee_user_id : null,
			}));
		},
		[defaultAgentKey],
	);

	const assigneeLabel = memberOptions.find((o) => o.value === assignee.primary_assignee_user_id)?.label;

	/**
	 * Grow to fit, but never past `max` — an uncapped scrollHeight assignment
	 * lets a long paste push the dialog (and its footer) off screen.
	 */
	const autoGrow = useCallback((el: HTMLTextAreaElement, max: number) => {
		el.style.height = "auto";
		el.style.height = `${Math.min(el.scrollHeight, max)}px`;
		el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden";
	}, []);

	const handleSubmit = useCallback(async () => {
		if (!title.trim() || submitting) {
			return;
		}
		setSubmitting(true);
		try {
			await onSubmit({
				title: title.trim(),
				description: description.trim() || null,
				phase_id: projectId ? phaseId : null,
				project_id: projectId,
				primary_assignee_kind: assignee.primary_assignee_kind,
				primary_assignee_user_id: assignee.primary_assignee_user_id,
				primary_assignee_agent_type_key: assignee.primary_assignee_agent_type_key,
			});
			onOpenChange(false);
		} catch {
			setSubmitting(false);
		}
	}, [title, description, phaseId, projectId, assignee, submitting, onSubmit, onOpenChange]);

	const whoOptions = useMemo<SegmentOption[]>(() => {
		return [
			{ label: t("newTask.kindNone"), value: "none" },
			...(memberOptions.length > 0 ? [{ icon: Users, label: t("newTask.whoTeam"), value: "user" }] : []),
			...(agent ? [{ icon: Bot, label: t("newTask.whoAgent"), value: "agent" }] : []),
		];
	}, [memberOptions.length, agent, t]);

	const canContinue = Boolean(title.trim());
	const canSubmit =
		canContinue &&
		!submitting &&
		(kind === "none" ||
			(kind === "agent"
				? Boolean(assignee.primary_assignee_agent_type_key)
				: Boolean(assignee.primary_assignee_user_id)));

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent
				className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
				showCloseButton={false}
			>
				{/* Header */}
				<div className="flex items-center justify-between gap-4 border-b px-6 py-3.5">
					<span className="font-semibold text-base">{t("newTask.title")}</span>
					<button
						className="rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground"
						onClick={() => onOpenChange(false)}
						type="button"
					>
						<X className="h-4 w-4" />
					</button>
				</div>

				{/* Body */}
				<div className="flex min-h-[300px] flex-1 flex-col gap-2 overflow-hidden px-6 py-5">
					<textarea
						autoFocus
						className="max-h-24 w-full resize-none overflow-hidden bg-transparent font-semibold text-xl outline-none placeholder:text-muted-foreground/50"
						onChange={(e) => {
							setTitle(e.target.value);
							autoGrow(e.target, TITLE_MAX_HEIGHT);
						}}
						onKeyDown={(e) => {
							if (e.key === "Enter" && !e.shiftKey) {
								e.preventDefault();
								descriptionRef.current?.focus();
							}
						}}
						placeholder={t("newTask.titlePlaceholder")}
						ref={titleRef}
						rows={1}
						value={title}
					/>

					<textarea
						className={`ui-thin-scrollbar min-h-0 w-full flex-1 resize-none overflow-y-auto bg-transparent pt-1 text-sm outline-none placeholder:text-muted-foreground/60 ${
							descriptionHasMore ? "ui-scroll-fade-b" : ""
						}`}
						onChange={(e) => {
							setDescription(e.target.value);
							syncDescriptionFade();
						}}
						onScroll={syncDescriptionFade}
						placeholder={t("newTask.descriptionPlaceholder")}
						ref={descriptionRef}
						value={description}
					/>
					{/* Where it belongs, at the foot of the step: [Project] in
                  [Phase] — a task inside a project belongs to one of its
                  phases. */}
					<div className="flex flex-wrap items-center gap-1.5 pt-1 text-muted-foreground text-xs">
						{projectsQuery.isError ? null : project ? (
							<span className={lockedPillClass}>
								<FolderKanban className="h-3 w-3 text-muted-foreground" />
								<span className="max-w-[160px] truncate text-foreground">{project.title}</span>
							</span>
						) : (
							<Popover modal onOpenChange={setProjectOpen} open={projectOpen}>
								<PopoverTrigger asChild>
									<button className={pillClass} type="button">
										{selectedProject ? (
											<>
												<FolderKanban className="h-3 w-3 text-muted-foreground" />
												<span className="max-w-[160px] truncate text-foreground">
													{selectedProject.title}
												</span>
											</>
										) : (
											<>
												<FolderKanban className="h-3 w-3" />
												<span>{t("newTask.projectPlaceholder")}</span>
											</>
										)}
									</button>
								</PopoverTrigger>
								<PopoverContent align="start" className="w-72 p-0">
									<ProjectSelectorContent
										onSelect={(id) => {
											setProjectId(id);
											setPhaseId(null);
											setProjectOpen(false);
										}}
										projectId={projectId}
										projects={projects}
									/>
								</PopoverContent>
							</Popover>
						)}

						{projectId ? (
							<>
								<span>{t("newTask.inLabel")}</span>
								<Popover modal onOpenChange={setPhaseOpen} open={phaseOpen}>
									<PopoverTrigger asChild>
										<button className={pillClass} type="button">
											<Layers className="h-3 w-3" />
											<span className={selectedPhase ? "max-w-[160px] truncate text-foreground" : ""}>
												{selectedPhase?.title ?? t("newTask.phasePlaceholder")}
											</span>
										</button>
									</PopoverTrigger>
									<PopoverContent align="start" className="w-72 p-0">
										<PhaseSelectorContent
											noPhaseLabel={t("newTask.noPhase")}
											onSelect={(id) => {
												setPhaseId(id);
												setPhaseOpen(false);
											}}
											phaseId={phaseId}
											phases={phases}
											searchPlaceholder={t("newTask.searchPhases")}
										/>
									</PopoverContent>
								</Popover>
							</>
						) : null}
					</div>
					<div className="space-y-2.5 pt-3">
						<p className={sectionLabelClass}>{t("newTask.whoLabel")}</p>
						<SegmentedChoice
							onChange={(next) => setKind(next as PrimaryAssigneeKind)}
							options={whoOptions}
							value={kind}
						/>
						{kind === "user" ? (
							<Popover modal onOpenChange={setAssigneeOpen} open={assigneeOpen}>
								<PopoverTrigger asChild>
									<button className={fieldRowClass} type="button">
										<span className="flex min-w-0 items-center gap-2">
											<UserRound className="h-4 w-4 shrink-0 text-muted-foreground" />
											<span className={`truncate ${assigneeLabel ? "" : "text-muted-foreground"}`}>
												{assigneeLabel ?? t("newTask.pickPerson")}
											</span>
										</span>
										<ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
									</button>
								</PopoverTrigger>
								<PopoverContent align="start" className="w-80 p-0">
									<AssigneeOptionSelectorContent
										emptyLabel={t("newTask.noAssigneeMatch")}
										kind="user"
										onSelect={(value) => {
											setAssignee((prev) => ({
												...prev,
												primary_assignee_agent_type_key: null,
												primary_assignee_user_id: value,
											}));
											setAssigneeOpen(false);
										}}
										options={memberOptions}
										searchPlaceholder={t("newTask.searchAssignees")}
										selected={assignee.primary_assignee_user_id}
									/>
								</PopoverContent>
							</Popover>
						) : kind === "agent" ? (
							<p className="text-muted-foreground text-xs">{t("newTask.hintAgent")}</p>
						) : null}
					</div>
				</div>

				<div className="flex items-center justify-between border-t bg-muted/30 px-6 py-3">
					<Button onClick={() => onOpenChange(false)} type="button" variant="ghost">
						{t("newTask.cancel")}
					</Button>
					<Button disabled={!canSubmit} onClick={handleSubmit} type="button">
						{submitting ? (
							<>
								<Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
								{t("newTask.creating")}
							</>
						) : (
							t("newTask.createButton")
						)}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
