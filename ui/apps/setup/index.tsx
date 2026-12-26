// The one page of Setup.

import { Route, Routes } from "../../platform/router.tsx";
import { SetupPage } from "./setup-page.tsx";

export const SetupPages = () => (
	<Routes>
		<Route element={<SetupPage />} path="/mdl/setup" />
	</Routes>
);
