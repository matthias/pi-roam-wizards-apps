import { format } from "date-fns";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { createTimeEntry, deleteTimeEntry, joinTask, type TimeEntry, updateTimeEntry } from "../api.ts";
import type { EntryDialogDraft, EntryDialogResult } from "../components/calendar/calendar-entry-dialog.tsx";
import { minutesToTime } from "../components/calendar/calendar-utils.ts";
import { optimisticId, useOptimisticTimeTracking } from "./use-optimistic-time-tracking.ts";

export function useCalendarEntryOperations(userId: string, weekStart: string, saveFailedMessage: string) {
	const optimistic = useOptimisticTimeTracking(userId, weekStart);
	const [savingIds, setSavingIds] = useState<Set<string>>(new Set());

	const run = useCallback(async <T>(entryId: string, operation: () => Promise<T>): Promise<T> => {
		setSavingIds((current) => new Set(current).add(entryId));
		try {
			return await operation();
		} finally {
			setSavingIds((current) => {
				const next = new Set(current);
				next.delete(entryId);
				return next;
			});
		}
	}, []);

	const move = useCallback(
		(entry: TimeEntry, day: Date, startMin: number) => {
			const date = format(day, "yyyy-MM-dd");
			const start_time = minutesToTime(startMin);
			void run(entry.id, () =>
				optimistic.moveEntry({ date, entryId: entry.id, start_time }, () =>
					updateTimeEntry(entry.id, { date, start_time }),
				),
			).catch((error) => toast.error(error instanceof Error ? error.message : saveFailedMessage));
		},
		[optimistic, run, saveFailedMessage],
	);

	const resize = useCallback(
		(entry: TimeEntry, startMin: number, durationMin: number) => {
			const start_time = minutesToTime(startMin);
			const hours = durationMin / 60;
			void run(entry.id, () =>
				optimistic.updateEntry(entry.id, { hours, start_time }, () =>
					updateTimeEntry(entry.id, { hours, start_time }),
				),
			).catch((error) => toast.error(error instanceof Error ? error.message : saveFailedMessage));
		},
		[optimistic, run, saveFailedMessage],
	);

	const submit = useCallback(
		async (draft: EntryDialogDraft | null, result: EntryDialogResult): Promise<void> => {
			const entry = draft?.entry;
			if (!entry) {
				if (!(result.identity && result.targetRow)) {
					return;
				}
				const temporaryId = optimisticId();
				const row =
					result.targetRow.id === "dialog-target" ? { ...result.targetRow, id: optimisticId() } : result.targetRow;
				await run(temporaryId, async () => {
					await optimistic.saveEntry(
						{
							...result.identity,
							date: result.date,
							discipline: result.discipline,
							hours: result.hours,
							notes: result.notes,
							row,
							start_time: result.start_time,
							temporaryId,
							userId,
						},
						() =>
							createTimeEntry({
								...result.identity,
								date: result.date,
								discipline: result.discipline,
								hours: result.hours,
								notes: result.notes,
								start_time: result.start_time,
								user_id: userId,
							}),
					);
				});
				if (result.taskId) {
					void joinTask(result.taskId, userId).catch(() => {});
				}
				return;
			}

			const dateChanged = result.date !== entry.date;
			const identityChanged = result.identity !== null;
			const startChanged = (result.start_time ?? null) !== (entry.start_time ?? null);
			if (dateChanged || identityChanged) {
				await run(entry.id, () =>
					optimistic.moveEntry(
						{
							...(result.identity ?? {}),
							date: result.date,
							discipline: result.discipline,
							entryId: entry.id,
							hours: result.hours,
							notes: result.notes,
							start_time: result.start_time,
						},
						() =>
							updateTimeEntry(entry.id, {
								...(result.identity ?? {}),
								date: result.date,
								discipline: result.discipline,
								hours: result.hours,
								notes: result.notes,
								start_time: result.start_time,
							}),
					),
				);
				return;
			}

			await run(entry.id, () =>
				optimistic.updateEntry(
					entry.id,
					{
						discipline: result.discipline,
						hours: result.hours,
						notes: result.notes,
						...(startChanged ? { start_time: result.start_time } : {}),
					},
					() =>
						updateTimeEntry(entry.id, {
							discipline: result.discipline,
							hours: result.hours,
							notes: result.notes,
							...(startChanged ? { start_time: result.start_time } : {}),
						}),
				),
			);
		},
		[optimistic, run, userId],
	);

	const remove = useCallback(
		async (entry: TimeEntry): Promise<void> => {
			await run(entry.id, () => optimistic.deleteEntry(entry.id, () => deleteTimeEntry(entry.id)));
		},
		[optimistic, run],
	);

	return { move, remove, resize, savingIds, submit };
}
