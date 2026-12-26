import { RotateCcw, X } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "../../../../platform/i18n.ts";
import { Button } from "../../../../ui-core/components/ui/button.tsx";
import { Checkbox } from "../../../../ui-core/components/ui/checkbox.tsx";
import {
	Command,
	CommandEmpty,
	CommandInput,
	CommandItem,
	CommandList,
} from "../../../../ui-core/components/ui/command.tsx";
import { Input } from "../../../../ui-core/components/ui/input.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../../../ui-core/components/ui/popover.tsx";
import { cn } from "../../../../ui-core/utils.ts";
import {
	clearFilter,
	isFilterActive,
	REPORT_PATTERN_FIELDS,
	type ReportBuilderState,
	type ReportFilterField,
	type ReportListField,
	type ReportPatternField,
} from "../../lib/report-url-state.ts";

export interface FilterOption {
	id: string;
	label: string;
}

export interface ListFilterConfig {
	emptyLabel: string;
	field: ReportListField;
	options: FilterOption[];
}

function isPatternField(field: ReportFilterField): field is ReportPatternField {
	return (REPORT_PATTERN_FIELDS as readonly string[]).includes(field);
}

/**
 * Searchable value picker. Two distinct click targets per row, per the agreed
 * interaction: the checkbox toggles just that item, the label solos it (selects
 * it and drops everything else). Solo is the common move when a list runs to
 * hundreds of entries, so it gets the larger hit area.
 */
function ListFilterPopoverBody({
	config,
	onChange,
	selected,
}: {
	config: ListFilterConfig;
	onChange: (next: string[]) => void;
	selected: string[];
}) {
	const { t } = useTranslation("time-tracking");

	const toggle = (id: string) => {
		onChange(selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id]);
	};

	if (config.options.length === 0) {
		return <p className="px-3 py-4 text-muted-foreground text-xs">{config.emptyLabel}</p>;
	}

	return (
		<Command>
			<CommandInput className="h-9" placeholder={t("reports.filters.searchPlaceholder")} />
			{/* `p-1` insets the rows so an item's `rounded-sm` highlight reads as a
          rounded pill inside the popover instead of butting into its border. */}
			<CommandList className="max-h-64 p-1">
				<CommandEmpty>{t("reports.filters.noMatches")}</CommandEmpty>
				{config.options.map((option) => {
					const checked = selected.includes(option.id);
					return (
						<CommandItem
							className="group gap-2"
							key={option.id}
							// Selecting the row (click on the label, or Enter) solos it.
							onSelect={() => onChange([option.id])}
							value={option.label}
						>
							{/* Swallow the click so the checkbox toggles instead of soloing.
                  The Checkbox itself is inert — this span owns the interaction,
                  which keeps cmdk's single-click-per-row model intact. */}
							<span
								aria-label={t("reports.filters.toggleItem", {
									name: option.label,
								})}
								className="flex cursor-pointer items-center"
								onClick={(event) => {
									event.stopPropagation();
									toggle(option.id);
								}}
								onPointerDown={(event) => event.stopPropagation()}
								role="button"
								tabIndex={-1}
							>
								<Checkbox checked={checked} className="pointer-events-none" />
							</span>
							{/* The solo cues (underline + "nur") hang off THIS zone, not the
                  whole row: hovering the checkbox must not advertise soloing,
                  since that is the one spot that toggles instead. Hover-gated
                  rather than `data-[selected=true]` because cmdk auto-selects
                  the first item on open. */}
							<span className="group/solo flex min-w-0 flex-1 cursor-pointer items-center gap-2">
								<span className="truncate underline-offset-2 group-hover/solo:underline">{option.label}</span>
								<span className="ml-auto shrink-0 text-[10px] text-muted-foreground opacity-0 group-hover/solo:opacity-100">
									{t("reports.filters.onlyHint")}
								</span>
							</span>
						</CommandItem>
					);
				})}
			</CommandList>
			<div className="flex items-center justify-between border-t px-2 py-1.5">
				<span className="text-[11px] text-muted-foreground">
					{selected.length === 0
						? t("reports.filters.allIncluded")
						: t("reports.filters.selectedCount", { count: selected.length })}
				</span>
				<Button
					className="h-6 gap-1.5 px-2 text-xs"
					disabled={selected.length === 0}
					onClick={() => onChange([])}
					size="sm"
					type="button"
					variant="ghost"
				>
					{t("reports.filters.reset")}
					<RotateCcw className="size-3" />
				</Button>
			</div>
		</Command>
	);
}

/**
 * Row chrome deliberately mirrors SortableGroupByRow in report-settings-panel —
 * the two sections sit directly above one another, so matching height and
 * padding keeps the sidebar reading as one list rather than two.
 */
function FilterRow({
	active,
	children,
	label,
	onClear,
	summary,
}: {
	active: boolean;
	children: React.ReactNode;
	label: string;
	onClear: () => void;
	summary: string;
}) {
	const { t } = useTranslation("time-tracking");
	return (
		<div className="flex items-center gap-1 rounded-md bg-muted/40 px-1.5 py-1">
			<Popover>
				<PopoverTrigger asChild>
					<Button
						className="h-6 min-w-0 flex-1 justify-start gap-1.5 px-1 font-normal"
						type="button"
						variant="ghost"
					>
						<span className="shrink-0 text-muted-foreground text-xs">{label}</span>
						<span className={cn("truncate text-xs", !active && "text-muted-foreground/70")}>{summary}</span>
					</Button>
				</PopoverTrigger>
				<PopoverContent align="start" className="w-72 p-0">
					{children}
				</PopoverContent>
			</Popover>
			<Button
				aria-label={t("reports.filters.clearFilter", { name: label })}
				className="ml-auto size-6 shrink-0 p-0 text-muted-foreground"
				disabled={!active}
				onClick={onClear}
				size="icon"
				type="button"
				variant="ghost"
			>
				<X className="size-3.5" />
			</Button>
		</div>
	);
}

export interface ReportFiltersProps {
	listConfigs: ListFilterConfig[];
	onChange: (next: ReportBuilderState) => void;
	state: ReportBuilderState;
}

export function ReportFilters({ listConfigs, onChange, state }: ReportFiltersProps) {
	const { t } = useTranslation("time-tracking");

	const configByField = useMemo(() => new Map(listConfigs.map((config) => [config.field, config])), [listConfigs]);

	// Every dimension is always on screen showing "Alle". That is the point: the
	// default is include-everything, and each row is the affordance for narrowing
	// one dimension — nothing has to be discovered behind an "add" menu first.
	const allFields = useMemo<ReportFilterField[]>(
		() => [...listConfigs.map((config) => config.field), ...REPORT_PATTERN_FIELDS],
		[listConfigs],
	);

	const summaryForList = (field: ReportListField): string => {
		const selected = state[field];
		if (selected.length === 0) {
			return t("reports.filters.all");
		}
		if (selected.length === 1) {
			const options = configByField.get(field)?.options ?? [];
			return options.find((o) => o.id === selected[0])?.label ?? selected[0];
		}
		return t("reports.filters.selectedCount", { count: selected.length });
	};

	return (
		<div className="flex flex-col gap-1.5">
			{allFields.map((field) => {
				const label = t(`reports.filters.fields.${field}`);
				const active = isFilterActive(state, field);
				const clear = () => onChange(clearFilter(state, field));

				if (isPatternField(field)) {
					const value = state[field];
					return (
						<FilterRow
							active={active}
							key={field}
							label={label}
							onClear={clear}
							summary={value.trim() ? `"${value.trim()}"` : t("reports.filters.all")}
						>
							<div className="space-y-1.5 p-2">
								<Input
									autoFocus
									className="h-8"
									onChange={(event) => onChange({ ...state, [field]: event.target.value })}
									placeholder={t("reports.filters.patternPlaceholder")}
									value={value}
								/>
								<p className="text-[11px] text-muted-foreground">{t("reports.filters.patternHint")}</p>
							</div>
						</FilterRow>
					);
				}

				const config = configByField.get(field);
				if (!config) {
					return null;
				}
				return (
					<FilterRow active={active} key={field} label={label} onClear={clear} summary={summaryForList(field)}>
						<ListFilterPopoverBody
							config={config}
							onChange={(next) => onChange({ ...state, [field]: next })}
							selected={state[field]}
						/>
					</FilterRow>
				);
			})}
		</div>
	);
}
