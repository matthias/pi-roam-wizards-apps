import { closestCenter, DndContext, type DragEndEvent, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChartColumn, GripVertical, List, Loader2, Plus, Sparkles, X } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "../../../../platform/i18n.ts";
import { Badge } from "../../../../ui-core/components/ui/badge.tsx";
import { Button } from "../../../../ui-core/components/ui/button.tsx";
import { Checkbox } from "../../../../ui-core/components/ui/checkbox.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../../../../ui-core/components/ui/dropdown-menu.tsx";
import { Input } from "../../../../ui-core/components/ui/input.tsx";
import { Label } from "../../../../ui-core/components/ui/label.tsx";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../../../../ui-core/components/ui/select.tsx";
import { cn } from "../../../../ui-core/utils.ts";
import type { ReportGroupBy } from "../../api.ts";
import { clampTableBreak, defaultTableBreak } from "../../lib/report-table-break.ts";
import {
	DATE_PRESET_IDS,
	type DatePresetId,
	MAX_REPORT_GROUP_BY,
	REPORT_GROUP_BY_OPTIONS,
	resolveDatePreset,
} from "../../lib/report-time-presets.ts";
import type { ReportBuilderState } from "../../lib/report-url-state.ts";
import { type ListFilterConfig, ReportFilters } from "./report-filters.tsx";
import { ReportHeaderSettings } from "./report-header-settings.tsx";

function SettingsSection({
	children,
	description,
	title,
}: {
	children: React.ReactNode;
	description?: string;
	title?: string;
}) {
	return (
		<div className="space-y-2">
			{title || description ? (
				<div className="space-y-0.5">
					{title ? <h3 className="font-semibold text-sm">{title}</h3> : null}
					{description ? <p className="text-muted-foreground text-xs">{description}</p> : null}
				</div>
			) : null}
			<div className="ui-card-raised space-y-3 p-3">{children}</div>
		</div>
	);
}

function SortableGroupByRow({
	dimension,
	disableRemove,
	dragLabel,
	label,
	onRemove,
}: {
	dimension: ReportGroupBy;
	disableRemove: boolean;
	dragLabel: string;
	label: string;
	onRemove: () => void;
}) {
	const { attributes, isDragging, listeners, setNodeRef, transform, transition } = useSortable({ id: dimension });

	return (
		<div
			className={cn("flex items-center gap-1 rounded-md bg-muted/40 px-1.5 py-1", isDragging && "z-10 opacity-50")}
			ref={setNodeRef}
			style={{
				transform: CSS.Transform.toString(transform),
				transition,
			}}
		>
			{/* `role` restates what dnd-kit's `attributes` spread already sets — its
          draggable default role IS "button" — so this changes no behaviour. It
          has to come AFTER the spread (last wins) and be written literally, or
          the aria-label reads as unsupported to static a11y analysis. */}
			<div
				aria-label={dragLabel}
				className="flex size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground/60 hover:text-muted-foreground active:cursor-grabbing"
				{...attributes}
				{...listeners}
				role="button"
			>
				<GripVertical aria-hidden className="size-3.5" />
			</div>
			<Badge className="font-normal" variant="secondary">
				{label}
			</Badge>
			<Button
				className="ml-auto h-6 w-6 p-0 text-muted-foreground"
				disabled={disableRemove}
				onClick={onRemove}
				size="icon"
				type="button"
				variant="ghost"
			>
				<X className="size-3.5" />
			</Button>
		</div>
	);
}

export interface ReportSettingsPanelProps {
	clients: Array<{ id: string; label: string }>;
	disciplines: string[];
	onChange: (next: ReportBuilderState) => void;
	phases: Array<{ id: string; label: string }>;
	projects: Array<{ id: string; label: string }>;
	state: ReportBuilderState;
	tasks: Array<{ id: string; label: string }>;
	users: Array<{ id: string; label: string }>;
}

export function ReportSettingsPanel({
	clients,
	disciplines,
	onChange,
	phases,
	projects,
	state,
	tasks,
	users,
}: ReportSettingsPanelProps) {
	const { t } = useTranslation("time-tracking");

	const listConfigs = useMemo<ListFilterConfig[]>(
		() => [
			{
				field: "client_names",
				options: clients,
				emptyLabel: t("reports.settings.noClients"),
			},
			{
				field: "project_ids",
				options: projects,
				emptyLabel: t("reports.settings.noProjects"),
			},
			{
				field: "phase_ids",
				options: phases,
				emptyLabel: t("reports.settings.noPhases"),
			},
			{
				field: "task_ids",
				options: tasks,
				emptyLabel: t("reports.settings.noTasks"),
			},
			{
				field: "user_ids",
				options: users,
				emptyLabel: t("reports.settings.noUsers"),
			},
			{
				field: "disciplines",
				options: disciplines.map((d) => ({ id: d, label: d })),
				emptyLabel: t("reports.settings.noDisciplines"),
			},
		],
		[clients, disciplines, phases, projects, t, tasks, users],
	);

	const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

	const patch = (partial: Partial<ReportBuilderState>) => {
		const next = { ...state, ...partial };
		const reportType = partial.report_type ?? state.report_type;
		const breakOpts = reportType === "entries" ? { leafIsImplicit: true } : undefined;
		if (partial.group_by) {
			const kept = clampTableBreak(partial.group_by, state.table_break, breakOpts);
			next.table_break =
				partial.table_break === undefined
					? (kept ?? (state.table_break == null ? null : defaultTableBreak(partial.group_by, breakOpts)))
					: clampTableBreak(partial.group_by, partial.table_break, breakOpts);
		} else if (partial.table_break !== undefined) {
			next.table_break = clampTableBreak(state.group_by, partial.table_break, breakOpts);
		} else if (partial.report_type) {
			next.table_break = clampTableBreak(state.group_by, state.table_break, breakOpts);
		}
		onChange(next);
	};

	const unusedGroupBy = REPORT_GROUP_BY_OPTIONS.filter((option) => !state.group_by.includes(option));
	const groupByFull = state.group_by.length >= MAX_REPORT_GROUP_BY;
	// Entries: date is always the leaf column — every group_by can break tables.
	// Aggregations: last group_by is the leaf column.
	const parentDimensions = state.report_type === "entries" ? state.group_by : state.group_by.slice(0, -1);
	const tableBreakValue = state.table_break ?? "none";

	const handleGroupByDragEnd = (event: DragEndEvent) => {
		const { active, over } = event;
		if (!over || active.id === over.id) {
			return;
		}
		const oldIndex = state.group_by.indexOf(String(active.id) as ReportGroupBy);
		const newIndex = state.group_by.indexOf(String(over.id) as ReportGroupBy);
		if (oldIndex < 0 || newIndex < 0) {
			return;
		}
		patch({ group_by: arrayMove(state.group_by, oldIndex, newIndex) });
	};

	return (
		<div className="flex flex-col gap-5 print:hidden">
			<ReportHeaderSettings clientLabels={state.client_names} onChange={onChange} state={state} />

			<SettingsSection description={t("reports.settings.timeframeDescription")}>
				<div className="space-y-1.5">
					<Label className="text-xs" id="report-type-label">
						{t("reports.settings.reportType")}
					</Label>
					<div aria-labelledby="report-type-label" className="grid grid-cols-2 gap-2" role="radiogroup">
						{(
							[
								{
									value: "aggregations" as const,
									icon: ChartColumn,
									label: t("reports.settings.reportTypeAggregationsShort"),
								},
								{
									value: "entries" as const,
									icon: List,
									label: t("reports.settings.reportTypeEntriesShort"),
								},
							] as const
						).map((option) => {
							const selected = state.report_type === option.value;
							const Icon = option.icon;
							return (
								<button
									aria-checked={selected}
									className={cn(
										"flex flex-col items-center gap-1.5 rounded-lg border px-2 py-2.5 text-center transition-colors",
										selected
											? "border-primary bg-primary/5 text-foreground"
											: "border-border-soft bg-background text-muted-foreground hover:border-border hover:bg-muted/40 hover:text-foreground",
									)}
									key={option.value}
									onClick={() => patch({ report_type: option.value })}
									role="radio"
									type="button"
								>
									<Icon
										aria-hidden
										className={cn("size-4", selected ? "text-primary" : "text-muted-foreground")}
									/>
									<span className="font-medium text-[11px] leading-tight">{option.label}</span>
								</button>
							);
						})}
					</div>
				</div>

				{state.report_type === "entries" ? (
					<label className="flex cursor-pointer items-center gap-2 text-sm">
						<Checkbox
							checked={state.show_description}
							onCheckedChange={(checked) => patch({ show_description: checked === true })}
						/>
						<span>{t("reports.settings.showDescription")}</span>
					</label>
				) : (
					<div className="space-y-2">
						<label className="flex cursor-pointer items-center gap-2 text-sm">
							<Checkbox
								checked={state.show_description_summary}
								onCheckedChange={(checked) => patch({ show_description_summary: checked === true })}
							/>
							<span>{t("reports.settings.showDescriptionSummary")}</span>
						</label>
					</div>
				)}

				<div className="space-y-1.5">
					<Label className="text-xs" htmlFor="report-timeframe">
						{t("reports.settings.timeframe")}
					</Label>
					<Select
						onValueChange={(value) => {
							const preset = value as DatePresetId;
							if (preset === "custom") {
								patch({ date_preset: "custom" });
								return;
							}
							const range = resolveDatePreset(preset);
							patch({
								date_preset: preset,
								date_from: range.date_from,
								date_to: range.date_to,
							});
						}}
						value={state.date_preset}
					>
						<SelectTrigger className="h-8 w-full min-w-0" id="report-timeframe">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{DATE_PRESET_IDS.map((preset) => (
								<SelectItem key={preset} value={preset}>
									{t(`reports.presets.${preset}`)}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				{state.date_preset === "custom" ? (
					<div className="grid grid-cols-2 gap-2">
						<div className="space-y-1">
							<Label className="text-xs">{t("reports.settings.from")}</Label>
							<Input
								className="h-8"
								onChange={(e) => patch({ date_from: e.target.value, date_preset: "custom" })}
								type="date"
								value={state.date_from}
							/>
						</div>
						<div className="space-y-1">
							<Label className="text-xs">{t("reports.settings.to")}</Label>
							<Input
								className="h-8"
								onChange={(e) => patch({ date_to: e.target.value, date_preset: "custom" })}
								type="date"
								value={state.date_to}
							/>
						</div>
					</div>
				) : null}
			</SettingsSection>

			<SettingsSection
				description={
					state.report_type === "entries"
						? t("reports.settings.groupByDescriptionEntries")
						: t("reports.settings.groupByDescription")
				}
				title={t("reports.settings.groupBy")}
			>
				<DndContext
					collisionDetection={closestCenter}
					modifiers={[restrictToVerticalAxis]}
					onDragEnd={handleGroupByDragEnd}
					sensors={sensors}
				>
					<SortableContext items={state.group_by} strategy={verticalListSortingStrategy}>
						<div className="flex flex-col gap-1.5">
							{state.group_by.map((dimension) => (
								<SortableGroupByRow
									dimension={dimension}
									disableRemove={state.group_by.length <= 1}
									dragLabel={t("reports.settings.reorderDimension")}
									key={dimension}
									label={t(`reports.dimensions.${dimension}`)}
									onRemove={() =>
										patch({
											group_by: state.group_by.filter((d) => d !== dimension),
										})
									}
								/>
							))}
						</div>
					</SortableContext>
				</DndContext>
				{groupByFull ? (
					<p className="text-muted-foreground text-xs">
						{t("reports.settings.groupByLimit", {
							count: MAX_REPORT_GROUP_BY,
						})}
					</p>
				) : null}
				{unusedGroupBy.length > 0 && !groupByFull ? (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button className="h-8 w-full justify-start" type="button" variant="outline">
								<Plus className="mr-1.5 size-3.5" />
								{t("reports.settings.addDimension")}
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="start" className="w-48">
							{unusedGroupBy.map((dimension) => (
								<DropdownMenuItem
									key={dimension}
									onSelect={() =>
										patch({
											group_by: [...state.group_by, dimension],
										})
									}
								>
									{t(`reports.dimensions.${dimension}`)}
								</DropdownMenuItem>
							))}
						</DropdownMenuContent>
					</DropdownMenu>
				) : null}
				{parentDimensions.length > 0 ? (
					<div className="space-y-1.5 border-border-soft border-t pt-3">
						<Label className="text-xs" htmlFor="table-break">
							{t("reports.settings.tableBreak")}
						</Label>
						<Select
							onValueChange={(value) =>
								patch({
									table_break: value === "none" ? null : (value as ReportGroupBy),
								})
							}
							value={tableBreakValue}
						>
							<SelectTrigger className="h-8 w-full min-w-0" id="table-break">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="none">{t("reports.settings.tableBreakNone")}</SelectItem>
								{parentDimensions.map((dimension) => (
									<SelectItem key={dimension} value={dimension}>
										{t(`reports.dimensions.${dimension}`)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<p className="text-muted-foreground text-xs">{t("reports.settings.tableBreakHint")}</p>
					</div>
				) : null}
			</SettingsSection>

			<SettingsSection title={t("reports.settings.filters")}>
				<ReportFilters listConfigs={listConfigs} onChange={onChange} state={state} />
			</SettingsSection>
		</div>
	);
}
