import { useMemo } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import type { PageBreadcrumb } from "../../../platform/index.tsx";

/** The way back to the list, first in every title row of the invoices. */
export function useInvoicesModuleSecondaryShellNav() {
	const { t } = useTranslation("invoices");
	const moduleRootCrumb = useMemo<PageBreadcrumb>(() => ({ label: t("menu"), to: "/mdl/invoices" }), [t]);
	return { moduleRootCrumb };
}
