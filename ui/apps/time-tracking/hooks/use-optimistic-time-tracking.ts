import { addDays, format, parseISO } from "date-fns";
import { useCallback } from "react";
import { beginOptimisticUpdate, useQueryClient } from "../../../platform/query.ts";
import type { TimeEntry, TimesheetRow, TrackingRow } from "../api.ts";
import { addOptimisticRow, reconcileAddedRow, removeRow } from "../lib/time-tracking-row-cache.ts";
import {
	type MoveEntryInput,
	moveEntryOptimistically,
	type OptimisticEntryInput,
	reconcileMovedEntry,
	reconcileSavedEntry,
	removeEntry,
	type TimeTrackingWeek,
	updateEntryOptimistically,
	upsertOptimisticEntry,
} from "../lib/time-tracking-week-cache.ts";
import { timeTrackingKeys } from "./use-time-tracking.ts";

export function optimisticId(): string {
	return `opt_${crypto.randomUUID()}`;
}

export function useOptimisticTimeTracking(userId: string, weekStart: string) {
	const queryClient = useQueryClient();
	const queryKey = timeTrackingKeys.week(userId, weekStart);
	const weekEnd = format(addDays(parseISO(weekStart), 6), "yyyy-MM-dd");
	const belongsToWeek = useCallback(
		(entry: Pick<TimeEntry, "date" | "user_id">) =>
			entry.user_id === userId && entry.date >= weekStart && entry.date <= weekEnd,
		[userId, weekEnd, weekStart],
	);

	const saveEntry = useCallback(
		async (input: OptimisticEntryInput, write: () => Promise<TimeEntry>): Promise<TimeEntry> => {
			const transaction = await beginOptimisticUpdate<TimeTrackingWeek>(queryClient, {
				queryKey,
				update: (week) => upsertOptimisticEntry(week, input),
			});
			try {
				const saved = await write();
				queryClient.setQueryData<TimeTrackingWeek>(queryKey, (week) => reconcileSavedEntry(week, saved, input));
				return saved;
			} catch (error) {
				transaction.rollback();
				throw error;
			}
		},
		[queryClient, queryKey],
	);

	const deleteEntry = useCallback(
		async (entryId: string, write: () => Promise<unknown>): Promise<void> => {
			const transaction = await beginOptimisticUpdate<TimeTrackingWeek>(queryClient, {
				queryKey,
				update: (week) => removeEntry(week, entryId),
			});
			try {
				await write();
			} catch (error) {
				transaction.rollback();
				throw error;
			}
		},
		[queryClient, queryKey],
	);

	const moveEntry = useCallback(
		async (input: MoveEntryInput, write: () => Promise<TimeEntry>): Promise<TimeEntry> => {
			const target = {
				date: input.date,
				user_id: input.user_id ?? userId,
			};
			const transaction = await beginOptimisticUpdate<TimeTrackingWeek>(queryClient, {
				queryKey,
				update: (week) =>
					belongsToWeek(target) ? moveEntryOptimistically(week, input) : removeEntry(week, input.entryId),
			});
			try {
				const saved = await write();
				queryClient.setQueryData<TimeTrackingWeek>(queryKey, (week) =>
					belongsToWeek(saved)
						? reconcileMovedEntry(week, input.entryId, saved)
						: removeEntry(week, input.entryId),
				);
				return saved;
			} catch (error) {
				transaction.rollback();
				throw error;
			}
		},
		[belongsToWeek, queryClient, queryKey, userId],
	);

	const updateEntry = useCallback(
		async (entryId: string, patch: Partial<TimeEntry>, write: () => Promise<TimeEntry>): Promise<TimeEntry> => {
			const transaction = await beginOptimisticUpdate<TimeTrackingWeek>(queryClient, {
				queryKey,
				update: (week) => updateEntryOptimistically(week, entryId, patch),
			});
			try {
				const saved = await write();
				queryClient.setQueryData<TimeTrackingWeek>(queryKey, (week) => reconcileMovedEntry(week, entryId, saved));
				return saved;
			} catch (error) {
				transaction.rollback();
				throw error;
			}
		},
		[queryClient, queryKey],
	);

	const addRow = useCallback(
		async (row: TrackingRow, write: () => Promise<TimesheetRow>): Promise<TimesheetRow> => {
			const transaction = await beginOptimisticUpdate<TimeTrackingWeek>(queryClient, {
				queryKey,
				update: (week) => addOptimisticRow(week, row),
			});
			try {
				const saved = await write();
				queryClient.setQueryData<TimeTrackingWeek>(queryKey, (week) => reconcileAddedRow(week, row.id, saved));
				return saved;
			} catch (error) {
				transaction.rollback();
				throw error;
			}
		},
		[queryClient, queryKey],
	);

	const deleteRow = useCallback(
		async (rowId: string, write: () => Promise<unknown>): Promise<void> => {
			const transaction = await beginOptimisticUpdate<TimeTrackingWeek>(queryClient, {
				queryKey,
				update: (week) => removeRow(week, rowId),
			});
			try {
				await write();
			} catch (error) {
				transaction.rollback();
				throw error;
			}
		},
		[queryClient, queryKey],
	);

	return { addRow, deleteEntry, deleteRow, moveEntry, saveEntry, updateEntry };
}
