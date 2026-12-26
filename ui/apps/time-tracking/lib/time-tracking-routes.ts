export const timeTrackingPaths = {
	root: "/mdl/time-tracking",
	reports: "/mdl/time-tracking/reports",
	reportNew: "/mdl/time-tracking/reports/new",
	reportDetail: (id: string) => `/mdl/time-tracking/reports/${encodeURIComponent(id)}`,
} as const;

export const timeTrackingRoutePatterns = {
	root: "/mdl/time-tracking",
	reportsList: "/mdl/time-tracking/reports",
	reportNew: "/mdl/time-tracking/reports/new",
	reportDetail: "/mdl/time-tracking/reports/:reportId",
} as const;

export function isTimeTrackingReportsPath(pathname: string): boolean {
	return pathname === timeTrackingPaths.reports || pathname.startsWith(`${timeTrackingPaths.reports}/`);
}

export function isTimeTrackingRootPath(pathname: string): boolean {
	return pathname === timeTrackingPaths.root;
}
