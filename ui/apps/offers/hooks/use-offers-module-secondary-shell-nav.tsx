import { useMemo } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import type { PageBreadcrumb } from "../../../platform/index.tsx";

/** The way back to the list, first in every title row of the offers. */
export function useOffersModuleSecondaryShellNav() {
	const { t } = useTranslation("offers");
	const moduleRootCrumb = useMemo<PageBreadcrumb>(
		() => ({ label: t("menu.offers", { defaultValue: "Offers" }), to: "/mdl/offers" }),
		[t],
	);
	return { moduleRootCrumb };
}
