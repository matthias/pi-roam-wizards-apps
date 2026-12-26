import { useMemo } from "react";
import { mergeFields, same } from "../../../commercial-editor/merge-document.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { useLiveDraft } from "../../../platform/live-draft.ts";
import { useShownRecord } from "../../../platform/point.ts";
import { SettingsFormSection } from "../../../ui-core/components/admin/settings/settings-form-section.tsx";
import { Input } from "../../../ui-core/components/ui/input.tsx";
import { Label } from "../../../ui-core/components/ui/label.tsx";
import { getTaskSettings, updateTaskSettings } from "../api.ts";
import { TaskStatusesSettingsSection } from "../components/task-statuses-settings-section.tsx";
import { useTasksRootCrumb } from "../hooks/use-tasks-root-crumb.ts";
import type { TaskSettings } from "../src/schema/types.ts";
import { useTaskSettingsQuery } from "../tasks-queries.ts";

export function TasksSettingsPage() {
	const { t } = useTranslation("tasks");
	useShownRecord("settings", "only");
	const query = useTaskSettingsQuery();
	const { draft, change, saving } = useLiveDraft<TaskSettings>({
		id: "only",
		server: query.data,
		merge: mergeFields,
		save: async (from, to) => {
			if (same(from, to)) return false;
			await updateTaskSettings(to);
			return true;
		},
		read: getTaskSettings,
	});

	const rootCrumb = useTasksRootCrumb();

	const breadcrumbs = useMemo(() => [rootCrumb, { label: t("sidebar.settings") }], [rootCrumb, t]);

	const pageActions = useMemo(
		() => (saving ? <span className="text-muted-foreground text-xs">{t("settings.saving")}</span> : null),
		[saving, t],
	);

	usePageConfig({
		actions: pageActions,
		breadcrumbs,
	});

	if (draft === undefined) {
		return (
			<div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto p-page pb-10">
				<div className="w-full max-w-4xl space-y-6">
					<p className="wizards-late text-muted-foreground text-sm">
						{query.error instanceof Error ? query.error.message : t("settings.loading")}
					</p>
				</div>
			</div>
		);
	}

	return (
		<div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto p-page pb-10">
			<div className="w-full max-w-4xl space-y-6">
				<SettingsFormSection description={t("settings.description")} title={t("settings.title")}>
					<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
						<Label className="shrink-0 sm:w-48" htmlFor="tasks-identifier-prefix">
							{t("settings.identifierPrefix")}
						</Label>
						<Input
							className="min-w-0 flex-1 sm:max-w-xs"
							id="tasks-identifier-prefix"
							onChange={(e) =>
								change((prev) => ({
									...prev,
									identifier_prefix: e.target.value,
								}))
							}
							value={draft.identifier_prefix}
						/>
					</div>
					<p className="text-muted-foreground text-xs">{t("settings.identifierPrefixHint")}</p>
				</SettingsFormSection>

				<TaskStatusesSettingsSection
					onDefinitionsChange={(task_status_definitions) =>
						change((prev) => ({
							...prev,
							task_status_definitions,
						}))
					}
					taskStatusDefinitions={draft.task_status_definitions}
				/>
			</div>
		</div>
	);
}
