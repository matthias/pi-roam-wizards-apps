import type { ReactNode } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import {
	SettingsCard,
	SettingsCardSeparator,
	SettingsSection,
} from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar-settings.tsx";
import { DatePicker } from "../../../ui-core/components/ui/date-picker.tsx";
import { Switch } from "../../../ui-core/components/ui/switch.tsx";
import type { ProjectListItem, ProjectUpdateInput } from "../api.ts";
import { ProjectClientSettingsSection } from "./project-client-settings-section.tsx";

interface ProjectSettingsPanelProps {
	/** Called on every change: the panel has no Save button. Absent: only read. */
	onSave?: (patch: ProjectUpdateInput) => void;
	project: ProjectListItem;
	/** The phases have dates, and the project follows them. */
	followsPhases: boolean;
	/** The team section (with the contacts app), after the client. */
	team?: ReactNode;
}

/** Label left, control right — the offer sidebar's row. */
function SettingRow({ children, label }: { children: ReactNode; label: string }) {
	return (
		<div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
			<span className="shrink-0 text-muted-foreground text-sm">{label}</span>
			<div className="w-full min-w-0 sm:max-w-xs">{children}</div>
		</div>
	);
}

/** The project's client, team and time planning, beside its overview. */
export function ProjectSettingsPanel({ followsPhases, onSave, project, team }: ProjectSettingsPanelProps) {
	const { t } = useTranslation("projects");
	const plansTime = project.timeplan_enabled;

	return (
		<div className="flex flex-col gap-5">
			<ProjectClientSettingsSection
				clientId={project.client_id}
				clientName={project.client_name}
				onChange={onSave}
			/>

			{team}

			{/* The section's switch is the setting; its card exists only while on. */}
			<SettingsSection
				action={
					<Switch
						aria-label={t("detail.projectSettings.timeplanSection")}
						checked={plansTime}
						disabled={!onSave}
						onCheckedChange={(timeplan_enabled) =>
							// Dates belong to the time plan: without it there are none.
							onSave?.({
								timeplan_enabled,
								...(timeplan_enabled ? {} : { start_date: null, end_date: null }),
							})
						}
					/>
				}
				description={t("detail.projectSettings.timeplanSectionDescription")}
				title={t("detail.projectSettings.timeplanSection")}
			>
				{plansTime ? (
					<SettingsCard>
						<SettingRow label={t("detail.projectSettings.startDate")}>
							<DatePicker
								className="w-full"
								disabled={!onSave || followsPhases}
								onChange={(next) => onSave?.({ start_date: next || null })}
								value={project.start_date}
							/>
						</SettingRow>
						<SettingsCardSeparator />
						<SettingRow label={t("detail.projectSettings.endDate")}>
							<DatePicker
								className="w-full"
								disabled={!onSave || followsPhases}
								onChange={(next) => onSave?.({ end_date: next || null })}
								value={project.end_date}
							/>
						</SettingRow>
						{followsPhases ? (
							<p className="px-4 pb-4 text-muted-foreground text-xs">
								{t("detail.projectSettings.datesFollowPhases")}
							</p>
						) : null}
					</SettingsCard>
				) : null}
			</SettingsSection>
		</div>
	);
}
