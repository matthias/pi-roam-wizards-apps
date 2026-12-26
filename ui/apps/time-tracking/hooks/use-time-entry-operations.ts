// Saves, deletes and moves entries of the week table. The cell keeps what is being typed.

import { format, parseISO, startOfWeek } from "date-fns";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "../../../platform/i18n.ts";
import {
	createTimeEntry,
	deleteTimeEntry,
	deleteTimesheetRow,
	getPhasesCatalog,
	getProjectGeneralTasksCatalog,
	getTasksCatalog,
	type Option,
	STANDALONE_TASKS,
	type TimeEntry,
	type TrackingRow,
	updateTimeEntry,
} from "../api.ts";
import { disciplinePickerValue, normalizeDiscipline, UNSPECIFIED_PICKER_VALUE } from "../lib/discipline.ts";
import { entryMatchesRow } from "../lib/entry-row-match.ts";
import { optimisticId, useOptimisticTimeTracking } from "./use-optimistic-time-tracking.ts";

/** What an entry in this line is spent on: its records, or its words where it has none. */
export function buildEntryIdentity(row: TrackingRow) {
	const project_id = row.project_id === STANDALONE_TASKS ? null : (row.project_id ?? null);
	const linked = Boolean(project_id || row.phase_id || row.task_id);
	return {
		manual_phase_title: linked ? null : (row.manual_phase_title ?? null),
		manual_project_title: linked ? null : (row.manual_project_title ?? null),
		manual_task_title: linked ? null : (row.manual_task_title ?? null),
		phase_id: row.phase_id ?? null,
		project_id,
		task_id: row.task_id ?? null,
	};
}

export function useTimeEntryOperations(
	currentWeek: Date,
	selectedUser: string,
	showUserSelect: boolean,
	projectSelectionEnabled: boolean,
) {
	const { t } = useTranslation("time-tracking");
	const weekStart = format(startOfWeek(currentWeek, { weekStartsOn: 1 }), "yyyy-MM-dd");
	const optimistic = useOptimisticTimeTracking(selectedUser, weekStart);
	// Move-mode state (shared across cells because only one entry moves at a time).
	const [moveMode, setMoveMode] = useState<string | null>(null);
	const [moveDate, setMoveDate] = useState(new Date());
	const [moveProject, setMoveProject] = useState("");
	const [movePhase, setMovePhase] = useState("");
	const [moveTask, setMoveTask] = useState("");
	const [moveDiscipline, setMoveDiscipline] = useState("");
	const [moveUser, setMoveUser] = useState("");
	const [movePhases, setMovePhases] = useState<Option[]>([]);
	const [moveTasks, setMoveTasks] = useState<Option[]>([]);
	const [moveProjectComboOpen, setMoveProjectComboOpen] = useState(false);

	useEffect(() => {
		if (!(projectSelectionEnabled && moveProject)) {
			setMovePhases([]);
			return;
		}
		getPhasesCatalog(moveProject).then(setMovePhases);
	}, [moveProject, projectSelectionEnabled]);

	useEffect(() => {
		if (!(projectSelectionEnabled && moveProject)) {
			setMoveTasks([]);
			return;
		}
		const tasks =
			movePhase && movePhase !== "general" ? getTasksCatalog(movePhase) : getProjectGeneralTasksCatalog(moveProject);
		tasks.then(setMoveTasks);
	}, [moveProject, movePhase, projectSelectionEnabled]);

	const chooseMoveProject = (id: string) => {
		setMoveProject(id);
		setMovePhase("");
		setMoveTask("");
	};
	const chooseMovePhase = (id: string) => {
		setMovePhase(id);
		setMoveTask("");
	};

	// Per-entry in-flight lock — prevents two concurrent HTTP requests for the
	// exact same cell (e.g. Enter + blur arriving milliseconds apart).
	const savingEntries = useRef(new Set<string>());

	// -----------------------------------------------------------------------
	// The entries of a line on a day
	// -----------------------------------------------------------------------
	const getEntriesForRowAndDate = (row: TrackingRow, date: Date, timeEntries: TimeEntry[]) =>
		timeEntries.filter((entry) => {
			const matchesDate = parseISO(entry.date).toDateString() === date.toDateString();
			return matchesDate && entryMatchesRow(entry, row);
		});

	// -----------------------------------------------------------------------
	// Save — the cell calls this with already-resolved hours/notes/discipline
	// -----------------------------------------------------------------------
	const handleSaveEntry = async (
		row: TrackingRow,
		date: Date,
		entry: TimeEntry | undefined,
		hours: number,
		notes: string | null,
		discipline: string | null,
	) => {
		// Stable lock key: row identity + date (never entry.id, which may not
		// exist yet for new entries and changes after the first create).
		const dateStr = format(date, "yyyy-MM-dd");
		const lockKey = `${row.id}::${dateStr}`;
		if (savingEntries.current.has(lockKey)) {
			return;
		}

		const userId = selectedUser;

		savingEntries.current.add(lockKey);
		try {
			const nextDiscipline = normalizeDiscipline(discipline);
			const identity = buildEntryIdentity(row);
			const createPayload = {
				user_id: userId,
				date: dateStr,
				hours,
				notes,
				discipline: nextDiscipline ?? normalizeDiscipline(row.discipline),
				...identity,
			};

			await optimistic.saveEntry(
				{
					...identity,
					date: dateStr,
					discipline: createPayload.discipline,
					entryId: entry?.id,
					hours,
					notes,
					row,
					temporaryId: optimisticId(),
					userId,
				},
				() =>
					entry
						? updateTimeEntry(entry.id, { hours, notes, discipline: nextDiscipline })
						: createTimeEntry(createPayload),
			);
		} catch (error) {
			toast.error(error instanceof Error ? error.message : t("calendar.saveFailed"));
		} finally {
			savingEntries.current.delete(lockKey);
		}
	};

	// -----------------------------------------------------------------------
	// Delete
	// -----------------------------------------------------------------------
	const handleDeleteEntry = async (entryId: string) => {
		try {
			await optimistic.deleteEntry(entryId, () => deleteTimeEntry(entryId));
		} catch (error) {
			toast.error(error instanceof Error ? error.message : t("deleteFailed"));
		}
	};

	// -----------------------------------------------------------------------
	// Move
	// -----------------------------------------------------------------------
	const handleMoveEntry = async (entry: TimeEntry) => {
		const patch = {
			date: format(moveDate, "yyyy-MM-dd"),
			project_id: projectSelectionEnabled ? moveProject || null : null,
			phase_id: projectSelectionEnabled && movePhase && movePhase !== "general" ? movePhase : null,
			task_id: projectSelectionEnabled ? moveTask || null : null,
			discipline: normalizeDiscipline(
				moveDiscipline && moveDiscipline !== UNSPECIFIED_PICKER_VALUE ? moveDiscipline : null,
			),
			user_id: showUserSelect ? moveUser || entry.user_id : undefined,
			manual_project_title: projectSelectionEnabled ? null : (entry.manual_project_title ?? null),
			manual_phase_title: projectSelectionEnabled ? null : (entry.manual_phase_title ?? null),
			manual_task_title: projectSelectionEnabled ? null : (entry.manual_task_title ?? null),
		};
		try {
			await optimistic.moveEntry({ entryId: entry.id, ...patch }, () => updateTimeEntry(entry.id, patch));
			setMoveMode(null);
		} catch (error) {
			toast.error(error instanceof Error ? error.message : t("calendar.saveFailed"));
		}
	};

	const openMoveMode = (entry: TimeEntry) => {
		setMoveMode(entry.id);
		setMoveDate(parseISO(entry.date));
		setMoveProject(entry.project_id || "");
		setMovePhase(entry.phase_id || "");
		setMoveTask(entry.task_id || "");
		setMoveDiscipline(disciplinePickerValue(entry.discipline));
		setMoveUser(entry.user_id);
	};

	// -----------------------------------------------------------------------
	// Delete Row
	// -----------------------------------------------------------------------
	const handleDeleteRow = async (rowId: string) => {
		// An assigned task without time has nothing to delete.
		if (!rowId.startsWith("task-")) {
			try {
				await optimistic.deleteRow(rowId, () => deleteTimesheetRow(rowId));
			} catch (error) {
				toast.error(error instanceof Error ? error.message : t("deleteFailed"));
			}
		}
	};

	return {
		// Move state
		moveMode,
		setMoveMode,
		moveDate,
		setMoveDate,
		moveProject,
		setMoveProject: chooseMoveProject,
		movePhase,
		setMovePhase: chooseMovePhase,
		moveTask,
		setMoveTask,
		moveDiscipline,
		setMoveDiscipline,
		moveUser,
		setMoveUser,
		movePhases,
		moveTasks,
		moveProjectComboOpen,
		setMoveProjectComboOpen,
		// Handlers
		getEntriesForRowAndDate,
		handleSaveEntry,
		handleDeleteEntry,
		handleMoveEntry,
		openMoveMode,
		handleDeleteRow,
	};
}
