import { useMemo } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import type { PageBreadcrumb } from "../../../platform/index.tsx";
import { tasksPaths } from "../lib/tasks-routes.ts";

/** The way back to the list, first in every title row of the tasks. */
export function useTasksRootCrumb(): PageBreadcrumb {
	const { t } = useTranslation("tasks");
	return useMemo(() => ({ label: t("sidebar.tasks"), to: tasksPaths.list }), [t]);
}
