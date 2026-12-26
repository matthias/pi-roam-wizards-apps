import { FileBarChart, Plus, Receipt } from "lucide-react";
import { useMemo, useState } from "react";
import { TIME_TABLE } from "../../../../logic/import-time.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { AddButton } from "../../../platform/import.tsx";
import { usePageConfig } from "../../../platform/index.tsx";
import { useNavigate } from "../../../platform/router.tsx";
import {
	TopbarActionLabel,
	topbarIconButtonClassName,
} from "../../../ui-core/components/layout/shell/topbar-action-label.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { DropdownMenuItem } from "../../../ui-core/components/ui/dropdown-menu.tsx";
import { AddTrackingDialog } from "../components/add-tracking-dialog.tsx";
import { BillTimeDialog } from "../components/bill-time-dialog.tsx";
import { TimeTrackingCalendar } from "../components/calendar/time-tracking-calendar.tsx";
import { TimeTrackingTable } from "../components/time-tracking-table.tsx";
import { type ViewMode, ViewSwitch } from "../components/time-tracking-toolbar.tsx";
import { TimeTrackingUserSwitcher } from "../components/time-tracking-user-switcher.tsx";
import { WeekNavigation } from "../components/week-navigation.tsx";
import { useAddTrackingRow } from "../hooks/use-add-tracking-row.ts";
import { useTimeEntryOperations } from "../hooks/use-time-entry-operations.ts";
import { useTimeTracking } from "../hooks/use-time-tracking.ts";
import { timeTrackingPaths } from "../lib/time-tracking-routes.ts";

const VIEW_STORAGE_KEY = "wizards:time-tracking:view";

function loadViewPref(): ViewMode {
	try {
		return window.localStorage.getItem(VIEW_STORAGE_KEY) === "calendar" ? "calendar" : "table";
	} catch {
		return "table";
	}
}

export function TimeTrackingPage() {
	const { t } = useTranslation("time-tracking");
	const navigate = useNavigate();
	const [currentWeek, setCurrentWeek] = useState(new Date());
	const [selectedUser, setSelectedUser] = useState("");
	const [view, setView] = useState<ViewMode>(() => loadViewPref());
	const [billing, setBilling] = useState(false);
	const { context, userId, users, allProjects, disciplines, trackingRows, timeEntries, isLoading, loadError } =
		useTimeTracking(selectedUser, currentWeek);
	const projectsAvailable = context?.projects_available === true;
	const tasksAvailable = context?.tasks_available === true;
	const writes = context?.writes === true;
	const bills = context?.bills === true;

	const operations = useTimeEntryOperations(currentWeek, userId, users.length > 1, projectsAvailable);
	const addRow = useAddTrackingRow(currentWeek, userId, allProjects, projectsAvailable, tasksAvailable);
	const { setAddRowOpen } = addRow;

	const switchView = (next: ViewMode) => {
		setView(next);
		try {
			window.localStorage.setItem(VIEW_STORAGE_KEY, next);
		} catch {
			// The choice then holds for this visit only.
		}
	};

	const actions = useMemo(
		() => (
			<AddButton
				imports={{ app: "time", names: true, takes: TIME_TABLE, what: t("menu") }}
				label={t("addTracking")}
				onAdd={() => setAddRowOpen(true)}
			/>
		),
		[setAddRowOpen, t, writes],
	);
	const more = useMemo(
		() => (
			<>
				<DropdownMenuItem onClick={() => navigate(timeTrackingPaths.reports)}>
					<FileBarChart className="mr-2 size-4" />
					{t("sidebar.reports")}
				</DropdownMenuItem>
				{bills ? (
					<DropdownMenuItem onClick={() => setBilling(true)}>
						<Receipt className="mr-2 size-4" />
						{t("bill.open")}
					</DropdownMenuItem>
				) : null}
			</>
		),
		[bills, navigate, t],
	);
	const breadcrumbs = useMemo(() => [{ label: t("menu"), to: timeTrackingPaths.root }], [t]);
	usePageConfig({ breadcrumbs, actions, more });

	const toolbarActions = (
		<>
			{users.length > 1 ? (
				<TimeTrackingUserSwitcher onSelect={setSelectedUser} selectedUser={userId} users={users} />
			) : null}
			<ViewSwitch onChange={switchView} view={view} />
		</>
	);

	return (
		<div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden p-page">
			{view === "table" ? (
				<div className="shrink-0">
					<WeekNavigation actions={toolbarActions} currentWeek={currentWeek} onWeekChange={setCurrentWeek} />
				</div>
			) : null}

			{loadError ? <p className="shrink-0 text-destructive text-sm">{loadError}</p> : null}
			{context !== undefined && !writes ? (
				<p className="shrink-0 pb-2 text-muted-foreground text-xs">{t("viewOnly")}</p>
			) : null}

			{billing ? (
				<BillTimeDialog month={currentWeek} onClose={() => setBilling(false)} projects={allProjects} />
			) : null}

			<AddTrackingDialog
				addError={addRow.addError}
				addRowOpen={addRow.addRowOpen}
				allProjects={allProjects}
				allTasks={addRow.allTasks}
				availablePhases={addRow.availablePhases}
				availableTasks={addRow.availableTasks}
				disciplines={disciplines}
				hideTrigger
				manualPhaseTitle={addRow.manualPhaseTitle}
				manualProjectTitle={addRow.manualProjectTitle}
				manualTaskTitle={addRow.manualTaskTitle}
				onAdd={async () => {
					await addRow.handleAddRow();
				}}
				projectsAvailable={projectsAvailable}
				selectedDiscipline={addRow.selectedDiscipline}
				selectedPhase={addRow.selectedPhase}
				selectedProject={addRow.selectedProject}
				selectedTask={addRow.selectedTask}
				setAddRowOpen={addRow.setAddRowOpen}
				setManualPhaseTitle={addRow.setManualPhaseTitle}
				setManualProjectTitle={addRow.setManualProjectTitle}
				setManualTaskTitle={addRow.setManualTaskTitle}
				setSelectedDiscipline={addRow.setSelectedDiscipline}
				setSelectedPhase={addRow.setSelectedPhase}
				setSelectedProject={addRow.setSelectedProject}
				setSelectedTask={addRow.setSelectedTask}
				setTrackingMode={addRow.setTrackingMode}
				tasksAvailable={tasksAvailable}
				trackingMode={addRow.trackingMode}
			/>

			<div className="min-h-0 min-w-0 flex-1 overflow-auto">
				{view === "calendar" ? (
					<TimeTrackingCalendar
						allProjects={allProjects}
						currentWeek={currentWeek}
						disciplines={disciplines}
						isLoading={isLoading}
						onWeekChange={setCurrentWeek}
						projectsAvailable={projectsAvailable}
						tasksAvailable={tasksAvailable}
						timeEntries={timeEntries}
						toolbarActions={toolbarActions}
						trackingRows={trackingRows}
						userId={userId}
						writes={writes}
					/>
				) : (
					<fieldset className="contents" disabled={!writes}>
						<TimeTrackingTable
							allProjects={allProjects}
							currentWeek={currentWeek}
							disciplines={disciplines}
							getEntriesForRowAndDate={(row, date) => operations.getEntriesForRowAndDate(row, date, timeEntries)}
							onOpenDay={(day) => {
								setCurrentWeek(day);
								switchView("calendar");
							}}
							isLoading={isLoading}
							moveDate={operations.moveDate}
							moveDiscipline={operations.moveDiscipline}
							moveMode={operations.moveMode}
							movePhase={operations.movePhase}
							movePhases={operations.movePhases}
							moveProject={operations.moveProject}
							moveProjectComboOpen={operations.moveProjectComboOpen}
							moveTask={operations.moveTask}
							moveTasks={operations.moveTasks}
							moveUser={operations.moveUser}
							onAddTracking={() => addRow.setAddRowOpen(true)}
							onDeleteEntry={operations.handleDeleteEntry}
							onDeleteRow={operations.handleDeleteRow}
							onMoveEntry={operations.handleMoveEntry}
							onOpenMoveMode={operations.openMoveMode}
							onSaveEntry={operations.handleSaveEntry}
							projectSelectionEnabled={projectsAvailable}
							setMoveDate={operations.setMoveDate}
							setMoveDiscipline={operations.setMoveDiscipline}
							setMoveMode={operations.setMoveMode}
							setMovePhase={operations.setMovePhase}
							setMoveProject={operations.setMoveProject}
							setMoveProjectComboOpen={operations.setMoveProjectComboOpen}
							setMoveTask={operations.setMoveTask}
							setMoveUser={operations.setMoveUser}
							showUserSelect={users.length > 1}
							timeEntries={timeEntries}
							trackingRows={trackingRows}
							users={users}
						/>
					</fieldset>
				)}

				{context === undefined || projectsAvailable || tasksAvailable ? null : (
					<p className="text-muted-foreground text-xs">{t("manualModeHint")}</p>
				)}
			</div>
		</div>
	);
}
