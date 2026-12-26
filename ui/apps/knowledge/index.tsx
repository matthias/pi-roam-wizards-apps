// The pages of Knowledge by their addresses.

import { addTexts } from "../../platform/i18n.ts";
import { Route, Routes } from "../../platform/router.tsx";
import organizationDe from "../organization/locales/organization.de.json" with { type: "json" };
import organizationEn from "../organization/locales/organization.en.json" with { type: "json" };
import { CategoriesPage } from "./categories-page.tsx";
import { HomePage } from "./home-page.tsx";
import de from "./locales/de.json" with { type: "json" };
import en from "./locales/en.json" with { type: "json" };
import { PagePage } from "./page-page.tsx";
import { QuestionsPage } from "./questions-page.tsx";

addTexts({ knowledge: de, organization: organizationDe }, { knowledge: en, organization: organizationEn });

export const KnowledgePages = () => (
	<Routes>
		<Route element={<HomePage />} path="/mdl/knowledge" />
		<Route element={<QuestionsPage />} path="/mdl/knowledge/questions" />
		<Route element={<CategoriesPage />} path="/mdl/knowledge/categories" />
		<Route element={<CategoriesPage />} path="/mdl/knowledge/categories/:id" />
		<Route element={<PagePage />} path="/mdl/knowledge/:id" />
	</Routes>
);
