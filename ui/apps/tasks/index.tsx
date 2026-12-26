// The tasks' pages by their addresses.

import { addTexts } from "../../platform/i18n.ts";
import { Route, Routes } from "../../platform/router.tsx";
import de from "./locales/de.json" with { type: "json" };
import en from "./locales/en.json" with { type: "json" };
import { TaskDetailPage } from "./pages/task-detail-page.tsx";
import { TasksListPage } from "./pages/tasks-list-page.tsx";
import { TasksSettingsPage } from "./pages/tasks-settings-page.tsx";

addTexts({ tasks: de }, { tasks: en });

export const TaskPages = () => (
	<Routes>
		<Route element={<TasksListPage />} path="/mdl/tasks" />
		<Route element={<TasksSettingsPage />} path="/mdl/tasks/settings" />
		<Route element={<TaskDetailPage />} path="/mdl/tasks/:id" />
	</Routes>
);
