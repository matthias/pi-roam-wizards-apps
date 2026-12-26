// The time app's pages by their addresses.

import { addTexts } from "../../platform/i18n.ts";
import { Route, Routes } from "../../platform/router.tsx";
import contactsDe from "../contacts/locales/de.json" with { type: "json" };
import contactsEn from "../contacts/locales/en.json" with { type: "json" };
import { timeTrackingRoutePatterns } from "./lib/time-tracking-routes.ts";
import de from "./locales/de.json" with { type: "json" };
import en from "./locales/en.json" with { type: "json" };
import { TimeTrackingPage } from "./pages/time-tracking-page.tsx";
import { TimeTrackingReportDetailPage } from "./pages/time-tracking-report-detail-page.tsx";
import { TimeTrackingReportsListPage } from "./pages/time-tracking-reports-list-page.tsx";

addTexts({ "time-tracking": de, contacts: contactsDe }, { "time-tracking": en, contacts: contactsEn });

export const TimePages = () => (
	<Routes>
		<Route element={<TimeTrackingPage />} path={timeTrackingRoutePatterns.root} />
		<Route element={<TimeTrackingReportsListPage />} path={timeTrackingRoutePatterns.reportsList} />
		<Route element={<TimeTrackingReportDetailPage key="new" />} path={timeTrackingRoutePatterns.reportNew} />
		<Route element={<TimeTrackingReportDetailPage key="saved" />} path={timeTrackingRoutePatterns.reportDetail} />
	</Routes>
);
