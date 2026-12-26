import { ListFilter } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { ListFilterChip } from "../../../ui-core/components/ui/list-toolbar.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { useProjectsList } from "../queries.ts";
import {
	clearProjectListFilters,
	hasActiveProjectListFilters,
	type ProjectListFilterState,
} from "./project-list-filters.ts";

interface ProjectListFilterBarProps {
	filtersExpanded: boolean;
	hasActiveChipFilters: boolean;
	onChange: (next: ProjectListFilterState) => void;
	value: ProjectListFilterState;
}

const choices = (found: (readonly [string | null, string | null | undefined])[]) =>
	[...new Map(found.filter(([id]) => id !== null))]
		.map(([value, label]) => ({ value: value!, label: label || value! }))
		.sort((a, b) => a.label.localeCompare(b.label));

export function ProjectListFilterBar({
	value,
	onChange,
	filtersExpanded,
	hasActiveChipFilters,
}: ProjectListFilterBarProps) {
	const { t } = useTranslation("projects");
	const allProjectsQuery = useProjectsList({ page: 1, pageSize: 200 });
	const allProjects = allProjectsQuery.data?.data;

	// Only who is a client or leads a project; more would find nothing.
	const clientOptions = useMemo(
		() => [
			{ value: "__all__", label: t("filters.allClients") },
			...choices((allProjects ?? []).map(({ client_id, client_name }) => [client_id, client_name])),
		],
		[allProjects, t],
	);
	const leadOptions = useMemo(
		() => [
			{ value: "__all__", label: t("filters.allLeads") },
			...choices(
				(allProjects ?? []).map(({ lead_id, project_team }) => [
					lead_id,
					project_team.find(({ user_id }) => user_id === lead_id)?.full_name,
				]),
			),
		],
		[allProjects, t],
	);

	const selectedClientLabel = useMemo(
		() => clientOptions.find((option) => option.value === (value.clientId ?? "__all__"))?.label,
		[clientOptions, value.clientId],
	);

	const selectedLeadLabel = useMemo(
		() => leadOptions.find((option) => option.value === (value.leadId ?? "__all__"))?.label,
		[leadOptions, value.leadId],
	);

	const showClearAll = hasActiveProjectListFilters(value);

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

			{clientOptions.length > 1 && (
				<ListFilterChip
					activeLabel={selectedClientLabel}
					ariaLabel={t("filters.client")}
					clearLabel={t("filters.clearClient")}
					isActive={!!value.clientId}
					label={t("filters.client")}
					onClear={() => onChange({ ...value, clientId: undefined })}
					onSelect={(clientId) =>
						onChange({
							...value,
							clientId: clientId === "__all__" ? undefined : clientId,
						})
					}
					options={clientOptions}
					value={value.clientId ?? "__all__"}
				/>
			)}

			<ListFilterChip
				activeLabel={selectedLeadLabel}
				ariaLabel={t("filters.lead")}
				clearLabel={t("filters.clearLead")}
				isActive={!!value.leadId}
				label={t("filters.lead")}
				onClear={() => onChange({ ...value, leadId: undefined })}
				onSelect={(leadId) =>
					onChange({
						...value,
						leadId: leadId === "__all__" ? undefined : leadId,
					})
				}
				options={leadOptions}
				value={value.leadId ?? "__all__"}
			/>

			{showClearAll ? (
				<Button
					className="h-8 px-2 text-sm"
					onClick={() => onChange(clearProjectListFilters())}
					size="sm"
					type="button"
					variant="link"
				>
					{t("filters.clearAll")}
				</Button>
			) : null}
		</div>
	);
}
