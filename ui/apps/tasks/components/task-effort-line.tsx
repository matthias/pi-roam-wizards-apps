import { Clock } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { showsField } from "../../../platform/point.ts";
import { Input } from "../../../ui-core/components/ui/input.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../../ui-core/components/ui/popover.tsx";
import type { Task, TaskUpdateInput } from "../src/schema/types.ts";
import { pillClass } from "./new-task-selectors.tsx";
import { TaskDisciplineCombobox } from "./task-discipline-combobox.tsx";

interface TaskEffortLineProps {
	disabled?: boolean;
	onChange: (patch: TaskUpdateInput) => void;
	task: Task;
}

/** What kind of work a task is, and how long it should take. */
export function TaskEffortLine({ disabled = false, onChange, task }: TaskEffortLineProps) {
	const { t } = useTranslation("tasks");
	const [open, setOpen] = useState(false);
	const [hours, setHours] = useState("");
	const triggerClassName = `${pillClass} disabled:cursor-default disabled:opacity-60`;

	const toggle = (next: boolean) => {
		if (next) setHours(task.hours === null ? "" : String(task.hours));
		else {
			const typed = hours.trim() === "" ? null : Number(hours);
			if (typed !== task.hours && !Number.isNaN(typed)) onChange({ hours: typed });
		}
		setOpen(next);
	};

	return (
		<>
			<span {...showsField("discipline")}>
				<TaskDisciplineCombobox
					disabled={disabled}
					onValueChange={(name) => onChange({ discipline: name || null })}
					triggerClassName={triggerClassName}
					value={task.discipline ?? ""}
				/>
			</span>
			<Popover modal={false} onOpenChange={toggle} open={open}>
				<PopoverTrigger asChild>
					<button className={triggerClassName} disabled={disabled} type="button" {...showsField("hours")}>
						<Clock className="h-3 w-3 text-muted-foreground" />
						<span className={task.hours === null ? "" : "text-foreground"}>
							{task.hours === null ? t("detail.hours") : `${task.hours} ${t("detail.hoursSuffix")}`}
						</span>
					</button>
				</PopoverTrigger>
				<PopoverContent align="start" className="w-40 p-2">
					<Input
						autoFocus
						min="0"
						onChange={(event) => setHours(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === "Enter") toggle(false);
						}}
						placeholder={t("detail.hours")}
						step="0.5"
						type="number"
						value={hours}
					/>
				</PopoverContent>
			</Popover>
		</>
	);
}
