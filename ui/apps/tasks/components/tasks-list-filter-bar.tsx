import { ListFilter } from "lucide-react";
import { useTranslation } from "../../../platform/i18n.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { ListFilterChip } from "../../../ui-core/components/ui/list-toolbar.tsx";
import { cn } from "../../../ui-core/utils.ts";
import type { TaskStatusDefinition } from "../src/schema/types.ts";

export type TasksGroupBy = "none" | "status" | "priority" | "assignee" | "project";

export interface TasksListFilterState {
	assignee: string; // "all" | "unassigned" | user_id
	groupBy: TasksGroupBy;
	priority: string; // "all" | "critical" | "high" | "medium" | "low"
	status: string; // "all" or specific status
}

export function getTasksGroupByOptions(
	t: (key: string) => string,
	showProjectGroupBy: boolean,
): { value: TasksGroupBy; label: string }[] {
	return [
		{ value: "none", label: t("sidebar.groupNoneShort") },
		{ value: "status", label: t("sidebar.groupStatus") },
		{ value: "priority", label: t("sidebar.groupPriority") },
		{ value: "assignee", label: t("sidebar.groupAssignee") },
		...(showProjectGroupBy
			? [
					{
						value: "project" as const,
						label: t("sidebar.groupProject"),
					},
				]
			: []),
	];
}

interface TasksListFilterBarProps {
	assigneeOptions: { id: string; name: string }[];
	filtersExpanded: boolean;
	hasActiveChipFilters: boolean;
	onChange: (next: TasksListFilterState) => void;
	statusOptions: TaskStatusDefinition[];
	value: TasksListFilterState;
}

export function TasksListFilterBar({
	value,
	onChange,
	filtersExpanded,
	hasActiveChipFilters,
	statusOptions,
	assigneeOptions,
}: TasksListFilterBarProps) {
	const { t } = useTranslation("tasks");

	const statusFilterOptions = [
		{ value: "all", label: t("list.filterAllStatuses") },
		...statusOptions.map((status) => ({
			value: status.id,
			label: status.label,
		})),
	];

	const assigneeFilterOptions = [
		{ value: "all", label: t("sidebar.allAssignees") },
		{ value: "unassigned", label: t("sidebar.unassigned") },
		...assigneeOptions.map((member) => ({
			value: member.id,
			label: member.name,
		})),
	];

	const priorityFilterOptions = [
		{ value: "all", label: t("list.filterAllPriorities") },
		{ value: "critical", label: t("priority.critical") },
		{ value: "high", label: t("priority.high") },
		{ value: "medium", label: t("priority.medium") },
		{ value: "low", label: t("priority.low") },
	];

	const selectedStatusLabel = statusFilterOptions.find((option) => option.value === value.status)?.label;

	const selectedAssigneeLabel = assigneeFilterOptions.find((option) => option.value === value.assignee)?.label;

	const selectedPriorityLabel = priorityFilterOptions.find((option) => option.value === value.priority)?.label;

	const hasActiveFilters = value.status !== "all" || value.assignee !== "all" || value.priority !== "all";

	const handleClearAll = () => {
		onChange({
			groupBy: value.groupBy,
			status: "all",
			assignee: "all",
			priority: "all",
		});
	};

	if (!filtersExpanded) {
		return null;
	}

	return (
		<div className="flex flex-wrap items-center gap-2">
			<span
				aria-hidden
				className={cn(
					"inline-flex h-8 w-8 shrink-0 items-center justify-center text-muted-foreground",
					hasActiveChipFilters && "text-foreground",
				)}
			>
				<span className="relative inline-flex">
					<ListFilter className="h-4 w-4" />
					{hasActiveChipFilters ? (
						<span className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-primary" />
					) : null}
				</span>
			</span>

			<ListFilterChip
				activeLabel={selectedStatusLabel}
				ariaLabel={t("list.status")}
				clearLabel={t("list.clearFilter")}
				isActive={value.status !== "all"}
				label={t("list.status")}
				onClear={() => onChange({ ...value, status: "all" })}
				onSelect={(status) => onChange({ ...value, status })}
				options={statusFilterOptions}
				value={value.status}
			/>

			<ListFilterChip
				activeLabel={selectedAssigneeLabel}
				ariaLabel={t("list.assignee")}
				clearLabel={t("list.clearFilter")}
				isActive={value.assignee !== "all"}
				label={t("list.assignee")}
				onClear={() => onChange({ ...value, assignee: "all" })}
				onSelect={(assignee) => onChange({ ...value, assignee })}
				options={assigneeFilterOptions}
				value={value.assignee}
			/>

			<ListFilterChip
				activeLabel={selectedPriorityLabel}
				ariaLabel={t("list.priority")}
				clearLabel={t("list.clearFilter")}
				isActive={value.priority !== "all"}
				label={t("list.priority")}
				onClear={() => onChange({ ...value, priority: "all" })}
				onSelect={(priority) => onChange({ ...value, priority })}
				options={priorityFilterOptions}
				value={value.priority}
			/>

			{hasActiveFilters ? (
				<Button className="h-8 px-2 text-sm" onClick={handleClearAll} size="sm" type="button" variant="link">
					{t("list.clearFilters")}
				</Button>
			) : null}
		</div>
	);
}
