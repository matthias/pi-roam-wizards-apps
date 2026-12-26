// The organization's pages by their addresses.

import { addTexts } from "../../platform/i18n.ts";
import { Route, Routes } from "../../platform/router.tsx";
import { CommercialSettingsPage } from "../commercial-settings/index.tsx";
import organizationDe from "./locales/organization.de.json" with { type: "json" };
import organizationEn from "./locales/organization.en.json" with { type: "json" };
import { BrandPage } from "./pages/brand-page.tsx";
import { DataPage } from "./pages/data-page.tsx";
import { OrganizationSettingsPage } from "./pages/organization-settings-page.tsx";
import { OverviewPage } from "./pages/overview-page.tsx";
import { TablePage } from "./pages/table-page.tsx";

addTexts({ organization: organizationDe }, { organization: organizationEn });

export const OrganizationPages = () => (
	<Routes>
		<Route element={<OverviewPage />} path="/mdl/organization" />
		<Route element={<OrganizationSettingsPage />} path="/mdl/organization-profile" />
		<Route element={<BrandPage />} path="/mdl/organization-brand" />
		<Route element={<DataPage />} path="/mdl/organization-data" />
		<Route element={<TablePage />} path="/mdl/organization-data/:id" />
		<Route element={<CommercialSettingsPage />} path="/mdl/commercial-settings" />
	</Routes>
);
