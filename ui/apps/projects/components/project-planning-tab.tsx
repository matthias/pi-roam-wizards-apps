import { DndContext, type DragEndEvent, DragOverlay, type DragStartEvent, type useSensors } from "@dnd-kit/core";
import type { PhaseTask, ProjectPhase, ProjectWithPhasesAndTasks, TaskStatusDefinition } from "../api.ts";
import { GeneralTasksSection } from "./general-tasks-section.tsx";
import { PhaseSection } from "./phase-section.tsx";
import { ProjectTimeplanSection } from "./project-timeplan-section.tsx";
import { TaskCard } from "./task-card.tsx";

interface ProjectPlanningTabProps {
	activeTask: PhaseTask | null;
	dateLocale?: string;
	/** The project may be changed. */
	editable: boolean;
	onAddTaskToPhase: (phaseId: string) => void;
	onDragEnd: (event: DragEndEvent) => void;
	onDragStart: (event: DragStartEvent) => void;
	onPhaseCreate: (title: string) => Promise<string | null>;
	/** Added a moment ago: its title waits to be typed. */
	addedPhaseId: string | null;
	onPhaseAdd: () => void;
	onPhaseDelete: (phase: ProjectPhase) => void;
	onPhaseTitleUpdate: (phaseId: string, title: string) => void | Promise<void>;
	onPhaseUpdate: (phaseId: string, startDate: string | null, endDate: string | null) => void | Promise<void>;
	onTaskAdd: () => void;
	onTaskDelete: (taskId: string) => void;
	onTaskEdit: (task: PhaseTask) => void;
	onTaskStatusChange: (taskId: string, status: string) => void;
	project: ProjectWithPhasesAndTasks;
	/** The tasks app is there, and its tasks may be changed. */
	showTasks: boolean;
	sensors: ReturnType<typeof useSensors>;
	tasksEditable: boolean;
	taskStatusDefinitions: TaskStatusDefinition[];
}

export function ProjectPlanningTab({
	project,
	dateLocale,
	activeTask,
	onDragStart,
	onDragEnd,
	sensors,
	onPhaseCreate,
	onPhaseTitleUpdate,
	onPhaseUpdate,
	addedPhaseId,
	onPhaseAdd,
	onPhaseDelete,
	onAddTaskToPhase,
	onTaskAdd,
	onTaskEdit,
	onTaskDelete,
	onTaskStatusChange,
	editable,
	showTasks,
	tasksEditable,
	taskStatusDefinitions,
}: ProjectPlanningTabProps) {
	const timeplanEnabled = project.timeplan_enabled;

	return (
		<DndContext onDragEnd={onDragEnd} onDragStart={onDragStart} sensors={sensors}>
			<div className="mt-0 space-y-6">
				{/* Without a time plan a project is a room for notes and tasks. */}
				{timeplanEnabled && (
					<ProjectTimeplanSection
						collapsible
						dateLocale={dateLocale}
						endDate={project.end_date}
						onPhaseCreate={editable ? onPhaseCreate : undefined}
						onPhaseAdd={editable ? onPhaseAdd : undefined}
						onPhaseTitleUpdate={editable ? onPhaseTitleUpdate : undefined}
						onPhaseUpdate={editable ? onPhaseUpdate : undefined}
						phases={project.phases}
						startDate={project.start_date}
					/>
				)}

				{showTasks ? (
					<GeneralTasksSection
						onAddTask={tasksEditable ? onTaskAdd : undefined}
						onTaskDelete={tasksEditable ? onTaskDelete : undefined}
						onTaskEdit={onTaskEdit}
						onTaskStatusChange={tasksEditable ? onTaskStatusChange : undefined}
						taskStatusDefinitions={taskStatusDefinitions}
						tasks={project.general_tasks}
					/>
				) : null}

				{project.phases.map((phase) => (
					<PhaseSection
						key={phase.id}
						onAddTask={tasksEditable ? onAddTaskToPhase : undefined}
						added={phase.id === addedPhaseId}
						onPhaseDelete={editable ? onPhaseDelete : undefined}
						onPhaseUpdate={editable ? onPhaseUpdate : undefined}
						onTaskDelete={tasksEditable ? onTaskDelete : undefined}
						onTaskEdit={onTaskEdit}
						onTaskStatusChange={tasksEditable ? onTaskStatusChange : undefined}
						phase={phase}
						showTasks={showTasks}
						taskStatusDefinitions={taskStatusDefinitions}
					/>
				))}
			</div>

			<DragOverlay>
				{activeTask ? (
					<div className="ui-card-raised overflow-hidden opacity-80">
						<TaskCard task={activeTask} taskStatusDefinitions={taskStatusDefinitions} />
					</div>
				) : null}
			</DragOverlay>
		</DndContext>
	);
}
