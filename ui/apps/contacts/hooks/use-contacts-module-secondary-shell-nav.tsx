import { useMemo } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import type { PageBreadcrumb } from "../../../platform/index.tsx";

/** The way back to the list, first in every title row of the contacts. */
export function useContactsModuleSecondaryShellNav() {
	const { t } = useTranslation("contacts");
	const moduleRootCrumb = useMemo<PageBreadcrumb>(() => ({ label: t("menu.contacts"), to: "/mdl/contacts" }), [t]);
	return { moduleRootCrumb };
}
