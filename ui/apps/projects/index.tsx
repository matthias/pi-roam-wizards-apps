// The projects' pages by their addresses.

import { addTexts } from "../../platform/i18n.ts";
import { Route, Routes } from "../../platform/router.tsx";
import contactsDe from "../contacts/locales/de.json" with { type: "json" };
import contactsEn from "../contacts/locales/en.json" with { type: "json" };
import tasksDe from "../tasks/locales/de.json" with { type: "json" };
import tasksEn from "../tasks/locales/en.json" with { type: "json" };
import de from "./locales/de.json" with { type: "json" };
import en from "./locales/en.json" with { type: "json" };
import { ProjectDetailPage, ProjectInPiPage } from "./pages/project-detail-page.tsx";
import { ProjectsListPage } from "./pages/projects-list-page.tsx";

addTexts(
	{ projects: de, tasks: tasksDe, contacts: contactsDe },
	{ projects: en, tasks: tasksEn, contacts: contactsEn },
);

export const ProjectPages = () => (
	<Routes>
		<Route element={<ProjectsListPage />} path="/mdl/projects" />
		<Route element={<ProjectDetailPage />} path="/mdl/projects/:id" />
		<Route element={<ProjectInPiPage />} path="/mdl/projects/in/:place" />
	</Routes>
);
