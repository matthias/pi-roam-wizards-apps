import { useMemo } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import type { PageBreadcrumb } from "../../../platform/index.tsx";

/** The way back to the list, first in every title row of the projects. */
export function useProjectsRootCrumb(): PageBreadcrumb {
	const { t } = useTranslation("projects");
	return useMemo(() => ({ label: t("menu.projects"), to: "/mdl/projects" }), [t]);
}
