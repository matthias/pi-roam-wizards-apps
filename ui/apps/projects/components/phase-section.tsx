import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Calendar, Plus, Star, Trash2 } from "lucide-react";
import { useTranslation } from "../../../platform/i18n.ts";
import { useAdding } from "../../../platform/lists.ts";
import { LiveText, TITLE_IN_PLACE } from "../../../platform/live-text.tsx";
import { showsRecord } from "../../../platform/point.ts";
import { Badge } from "../../../ui-core/components/ui/badge.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { DatePicker } from "../../../ui-core/components/ui/date-picker.tsx";
import { cn } from "../../../ui-core/utils.ts";
import type { PhaseTask, ProjectPhase, TaskStatusDefinition } from "../api.ts";
import { TASK_LIST_CARD_CLASS, TaskCard } from "./task-card.tsx";

interface PhaseSectionProps {
	onAddTask?: (phaseId: string) => void;
	/** Added a moment ago: its title waits to be typed. */
	added?: boolean;
	/** Without these the phase is only read. */
	onPhaseDelete?: (phase: ProjectPhase) => void;
	onPhaseUpdate?: (phaseId: string, startDate: string | null, endDate: string | null) => void | Promise<void>;
	onTaskDelete?: (taskId: string) => void;
	onTaskEdit?: (task: PhaseTask) => void;
	onTaskStatusChange?: (taskId: string, status: string) => void;
	phase: ProjectPhase & { tasks: PhaseTask[] };
	/** Without the tasks app a phase shows no tasks. */
	showTasks: boolean;
	taskStatusDefinitions: TaskStatusDefinition[];
}

export function PhaseSection({
	phase,
	added = false,
	onPhaseDelete,
	onPhaseUpdate,
	onAddTask,
	onTaskStatusChange,
	onTaskEdit,
	onTaskDelete,
	showTasks,
	taskStatusDefinitions,
}: PhaseSectionProps) {
	const { t, i18n } = useTranslation("projects");
	const formatDate = (d: string) => new Date(d).toLocaleDateString(i18n.language);
	const dateRange =
		phase.start_date && phase.end_date ? `${formatDate(phase.start_date)} – ${formatDate(phase.end_date)}` : null;

	const { set } = useAdding("phase");
	const { setNodeRef } = useDroppable({ id: `phase-${phase.id}` });

	const date = (field: "start_date" | "end_date", label: string) => (
		<DatePicker
			className="h-7 min-h-7 flex-none border-transparent bg-transparent px-2 font-normal text-sm shadow-none hover:border-input [&_svg]:hidden"
			onChange={(next) =>
				void onPhaseUpdate?.(
					phase.id,
					field === "start_date" ? next : phase.start_date,
					field === "end_date" ? next : phase.end_date,
				)
			}
			placeholder={label}
			value={phase[field]}
		/>
	);

	return (
		<div className="group/phase mt-6 space-y-3" {...showsRecord("phase", phase.id)}>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex min-w-48 flex-1 items-center gap-1">
					{onPhaseUpdate ? (
						<>
							<h3 className="min-w-0 font-heading font-semibold text-lg">
								<LiveText
									autoFocus={added}
									className={TITLE_IN_PLACE}
									entity="phase"
									field="title"
									fits={(text) => text.trim() !== ""}
									id={phase.id}
									label={t("detail.phaseForm.titlePlaceholder")}
									value={phase.title}
								/>
							</h3>
							<Button
								aria-label={t("detail.phaseForm.mainPhase")}
								aria-pressed={phase.is_main}
								className={cn(
									"size-7",
									phase.is_main
										? "text-primary"
										: "text-muted-foreground opacity-0 focus-visible:opacity-100 group-hover/phase:opacity-100 pointer-coarse:opacity-100",
								)}
								onClick={() => void set(phase.id, { is_main: !phase.is_main })}
								size="icon"
								title={t("detail.phaseForm.mainPhaseHint")}
								type="button"
								variant="ghost"
							>
								<Star className={cn("size-3.5", phase.is_main && "fill-current")} />
							</Button>
						</>
					) : (
						<>
							<h3 className="font-heading font-semibold text-lg">{phase.title}</h3>
							{phase.is_main && <Badge variant="outline">{t("detail.phaseForm.main")}</Badge>}
						</>
					)}
				</div>
				{onPhaseUpdate ? (
					<div className="flex items-center text-muted-foreground text-sm">
						{date("start_date", t("detail.phaseForm.startDate"))}
						<span aria-hidden>–</span>
						{date("end_date", t("detail.phaseForm.endDate"))}
						{onPhaseDelete ? (
							<Button
								aria-label={t("detail.phaseForm.deleteTitle")}
								className="size-7 text-muted-foreground opacity-0 hover:text-destructive focus-visible:opacity-100 group-hover/phase:opacity-100 pointer-coarse:opacity-100"
								onClick={() => onPhaseDelete(phase)}
								size="icon"
								type="button"
								variant="ghost"
							>
								<Trash2 className="size-3.5" />
							</Button>
						) : null}
					</div>
				) : dateRange ? (
					<div className="flex items-center gap-2 text-muted-foreground text-sm">
						<Calendar className="h-4 w-4" />
						<span>{dateRange}</span>
					</div>
				) : null}
			</div>
			{showTasks ? (
				<div className="min-h-[50px]" ref={setNodeRef}>
					<SortableContext items={phase.tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
						<div className="space-y-2">
							{phase.tasks.length > 0 ? (
								<div className={TASK_LIST_CARD_CLASS}>
									{phase.tasks.map((task) => (
										<TaskCard
											key={task.id}
											onDelete={onTaskDelete}
											onEdit={onTaskEdit}
											onStatusChange={onTaskStatusChange}
											task={task}
											taskStatusDefinitions={taskStatusDefinitions}
										/>
									))}
								</div>
							) : null}
							{onAddTask ? (
								<Button
									className="h-auto justify-start px-3 py-1.5 pl-8 text-muted-foreground"
									onClick={() => onAddTask(phase.id)}
									size="sm"
									type="button"
									variant="ghost"
								>
									<Plus className="mr-1 h-4 w-4" />
									{t("detail.addTask")}
								</Button>
							) : null}
						</div>
					</SortableContext>
				</div>
			) : null}
		</div>
	);
}
