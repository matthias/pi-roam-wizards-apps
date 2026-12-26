import { format, startOfWeek } from "date-fns";
import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "../../../platform/query.ts";
import { me } from "../../../platform/records.ts";
import { useDisciplinesQuery } from "../../commercial-settings/queries.ts";
import { getProjectsCatalog, getTeamMembersCatalog, getTimeTrackingContext, getTimeTrackingWeek } from "../api.ts";
import { catalogDisciplines } from "../lib/discipline.ts";

export const timeTrackingKeys = {
	all: ["time-tracking"] as const,
	week: (userId: string, weekStart: string) => [...timeTrackingKeys.all, "week", userId, weekStart] as const,
	reports: ["time-tracking", "saved-reports"] as const,
};

/** The week of the person chosen, or of the person looking. */
export function useTimeTracking(selectedUser: string, currentWeek: Date) {
	const queryClient = useQueryClient();
	const contextQuery = useQuery({
		queryKey: [...timeTrackingKeys.all, "context", me()?.id],
		queryFn: ({ signal }) => getTimeTrackingContext(),
	});
	const context = contextQuery.data;
	const usersQuery = useQuery({
		queryKey: [...timeTrackingKeys.all, "team", me()?.id],
		queryFn: ({ signal }) => getTeamMembersCatalog(signal),
	});
	const projectsQuery = useQuery({
		queryKey: [...timeTrackingKeys.all, "projects"],
		queryFn: ({ signal }) => getProjectsCatalog(signal),
	});
	const disciplinesQuery = useDisciplinesQuery();

	const weekStart = format(startOfWeek(currentWeek, { weekStartsOn: 1 }), "yyyy-MM-dd");
	const userId = selectedUser || context?.current_user.id || "";
	const weekQuery = useQuery({
		queryKey: timeTrackingKeys.week(userId, weekStart),
		queryFn: ({ signal }) => getTimeTrackingWeek(weekStart, userId, signal),
		enabled: userId !== "",
		// The rows stay while the next week of the same person loads; its hours carry their dates.
		placeholderData: (before, query) => (query?.queryKey.includes(userId) ? before : undefined),
	});

	const trackingRows = weekQuery.data?.rows ?? [];
	const timeEntries = weekQuery.data?.entries ?? [];
	const disciplines = useMemo(
		() =>
			catalogDisciplines(disciplinesQuery.data ?? [], [
				...(weekQuery.data?.rows ?? []).map((row) => row.discipline),
				...(weekQuery.data?.entries ?? []).map((entry) => entry.discipline),
			]),
		[disciplinesQuery.data, weekQuery.data],
	);

	return {
		context,
		userId,
		users: usersQuery.data ?? [],
		allProjects: projectsQuery.data ?? [],
		disciplines,
		trackingRows,
		timeEntries,
		isLoading: context === undefined || weekQuery.isLoading,
		loadError: (contextQuery.error ?? weekQuery.error)?.message ?? null,
		refetch: useCallback(() => queryClient.invalidateQueries({ queryKey: timeTrackingKeys.all }), [queryClient]),
	};
}
