import { Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { language, useTranslation } from "../../../platform/i18n.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../ui-core/components/ui/dialog.tsx";
import { NumberStepper } from "../../../ui-core/components/ui/number-stepper.tsx";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../../../ui-core/components/ui/tooltip.tsx";
import type { TimeEntry, TrackingRow } from "../api.ts";
import { disciplinePickerValue, normalizeDiscipline } from "../lib/discipline.ts";
import { MoveEntryDialog } from "./move-entry-dialog.tsx";
import { NotesPopover } from "./notes-popover.tsx";
import { useTimeTrackingContext } from "./time-tracking-context.tsx";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface TimeEntryCellProps {
	day: Date;
	/** Empty cells on the task header render a dense + instead of a stepper. */
	emptyAppearance?: "add" | "stepper";
	entry: TimeEntry | undefined;
	onDelete: () => void;
	onSave: (hours: number, notes: string | null, discipline: string | null, existing: TimeEntry | undefined) => void;
	row: TrackingRow;
}

function focusStaysInEntryEditor(relatedTarget: HTMLElement | null, disciplinePickerOpen: boolean): boolean {
	if (disciplinePickerOpen) {
		return true;
	}
	return Boolean(relatedTarget?.closest(".notes-popover") || relatedTarget?.closest('[data-slot="popover-content"]'));
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function TimeEntryDayCells({
	emptyAppearance = "stepper",
	row,
	weekDays,
}: {
	emptyAppearance?: "add" | "stepper";
	row: TrackingRow;
	weekDays: Date[];
}) {
	const ctx = useTimeTrackingContext();
	const { t } = useTranslation("time-tracking");
	return weekDays.map((day) => {
		const entries = ctx.getEntriesForRowAndDate(row, day);
		const [entry] = entries;
		if (entries.length > 1) {
			return (
				<td className="min-w-24 px-0.5 py-1 text-center md:min-w-0" key={day.toISOString()}>
					<button
						className="h-7 w-full rounded-md border border-dashed text-xs transition-colors hover:bg-accent lg:h-9 lg:text-sm"
						onClick={() => ctx.onOpenDay(day)}
						title={t("severalEntries", { count: entries.length })}
						type="button"
					>
						{(entries.reduce((sum, { hours }) => sum + Math.round(hours * 100), 0) / 100).toLocaleString(
							language(),
						)}
					</button>
				</td>
			);
		}
		return (
			<TimeEntryCell
				day={day}
				emptyAppearance={emptyAppearance}
				entry={entry}
				key={day.toISOString()}
				onDelete={() => {
					if (entry) {
						ctx.onDeleteEntry(entry.id);
					}
				}}
				onSave={(hours, notes, discipline, existing) => {
					ctx.onSaveEntry(row, day, existing ?? entry, hours, notes, discipline);
				}}
				row={row}
			/>
		);
	});
}

export function TimeEntryCell({ row, day, emptyAppearance = "stepper", entry, onSave, onDelete }: TimeEntryCellProps) {
	const { t } = useTranslation("time-tracking");
	const ctx = useTimeTrackingContext();

	// ------------------------------------------------------------------
	// UI state
	// ------------------------------------------------------------------
	const rowDiscipline = disciplinePickerValue(entry?.discipline ?? row.discipline);
	const [localHours, setLocalHours] = useState<string>(entry?.hours == null ? "" : String(entry.hours));
	const [notesOpen, setNotesOpen] = useState(false);
	const [localNotes, setLocalNotes] = useState<string>(entry?.notes ?? "");
	const [localDiscipline, setLocalDiscipline] = useState<string>(rowDiscipline);
	const [disciplinePickerOpen, setDisciplinePickerOpen] = useState(false);

	const cellRef = useRef<HTMLDivElement>(null);
	const popoverRef = useRef<HTMLDivElement>(null);
	const skipBlurSaveRef = useRef(false);

	const showAddTrigger = emptyAppearance === "add" && !entry;

	// The detail panel is portalled to <body> and positioned against the cell:
	// the timesheet scroller (overflow-x-auto) also clips vertically, which cut
	// the panel off for rows near the bottom of the table.
	const [panelPos, setPanelPos] = useState<{
		left: number;
		top: number;
		openUp: boolean;
	} | null>(null);

	useLayoutEffect(() => {
		if (!notesOpen) {
			setPanelPos(null);
			return;
		}

		const update = () => {
			const rect = cellRef.current?.getBoundingClientRect();
			if (!rect) {
				return;
			}
			const PANEL_WIDTH = 320;
			const PANEL_HEIGHT = 320;
			const MARGIN = 8;
			const spaceBelow = window.innerHeight - rect.bottom;
			const openUp = spaceBelow < PANEL_HEIGHT && rect.top > spaceBelow;
			const half = PANEL_WIDTH / 2;
			const centre = rect.left + rect.width / 2;
			setPanelPos({
				left: Math.min(Math.max(centre, half + MARGIN), window.innerWidth - half - MARGIN),
				top: openUp ? rect.top - 4 : rect.bottom + 4,
				openUp,
			});
		};

		update();
		// Capture phase so scrolling of any ancestor (the timesheet scroller, the
		// page) keeps the panel glued to its cell.
		window.addEventListener("scroll", update, true);
		window.addEventListener("resize", update);
		return () => {
			window.removeEventListener("scroll", update, true);
			window.removeEventListener("resize", update);
		};
	}, [notesOpen]);

	useLayoutEffect(() => {
		if (!(notesOpen && panelPos && showAddTrigger)) {
			return;
		}
		const input = popoverRef.current?.querySelector('input[data-time-entry-hours="true"]') as HTMLInputElement | null;
		input?.focus();
		input?.select();
	}, [notesOpen, panelPos, showAddTrigger]);

	// ------------------------------------------------------------------
	// Sync from server
	// ------------------------------------------------------------------
	useEffect(() => {
		const isFocused = cellRef.current?.contains(document.activeElement) ?? false;
		const serverHours = entry?.hours == null ? "" : String(entry.hours);

		// Keep typed hours on a still-empty cell; once a server entry vanishes
		// (moved/merged), clear even if focused so Speichern does not recreate
		// those hours or PATCH a deleted id.
		if (!(isFocused && entry)) {
			setLocalHours(serverHours);
		}
		if (!notesOpen) {
			setLocalNotes(entry?.notes ?? "");
			setLocalDiscipline(disciplinePickerValue(entry?.discipline ?? row.discipline));
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [entry?.id, entry?.hours, entry?.notes, entry?.discipline, row.discipline]);

	// ------------------------------------------------------------------
	// Save logic
	// ------------------------------------------------------------------
	function attemptSave(hoursStr: string, currentNotes: string, currentDiscipline: string) {
		const parsed = Number.parseFloat(hoursStr.replace(",", "."));
		const serverHours = entry?.hours ?? 0;

		const nextDiscipline = normalizeDiscipline(currentDiscipline);
		const prevDiscipline = normalizeDiscipline(entry?.discipline ?? row.discipline);

		if (!hoursStr.trim() || Number.isNaN(parsed) || parsed <= 0) {
			// Cleared
			if (entry) {
				onDelete();
				setLocalHours("");
			}
			return;
		}

		// Check what changed compared to the server entry
		const hoursChanged = parsed !== serverHours;
		const notesChanged = currentNotes !== (entry?.notes ?? "");
		const disciplineChanged = nextDiscipline !== prevDiscipline;

		if (!(hoursChanged || notesChanged || disciplineChanged)) {
			return;
		}

		const resolvedNotes = currentNotes.trim() ? currentNotes : (entry?.notes ?? null);

		// Pass the on-screen entry, not a later grid lookup. Choosing a discipline
		// can move this cell's hours off the row (realtime refetch) before Speichern
		// runs; a re-lookup then creates a second Design row instead of updating.
		onSave(parsed, resolvedNotes, nextDiscipline, entry);
		if (disciplineChanged && nextDiscipline !== normalizeDiscipline(row.discipline)) {
			setLocalHours("");
			setLocalNotes("");
		}
	}

	// ------------------------------------------------------------------
	// Render
	// ------------------------------------------------------------------
	const hasNotes = Boolean(localNotes.trim());
	const displayValue = localHours;

	return (
		<td title={entry?.billed ? t("billed") : undefined} className="min-w-24 px-0.5 py-1 text-center md:min-w-0">
			<TooltipProvider>
				<Tooltip delayDuration={300} open={hasNotes ? undefined : false}>
					<TooltipTrigger asChild>
						<div
							className="relative"
							onBlur={(e) => {
								if (skipBlurSaveRef.current) {
									skipBlurSaveRef.current = false;
									setNotesOpen(false);
									return;
								}
								const relatedTarget = e.relatedTarget as HTMLElement | null;
								// The discipline picker is portalled to document.body, so treat
								// it as still inside this editor or a save would fire mid-pick.
								if (focusStaysInEntryEditor(relatedTarget, disciplinePickerOpen)) {
									return;
								}
								attemptSave(localHours, localNotes, localDiscipline);
								setNotesOpen(false);
							}}
							onKeyDown={(e) => {
								const target = e.target as HTMLElement;
								const inPopover = Boolean(target.closest(".notes-popover"));

								if (e.key === "Tab" && !inPopover && !e.shiftKey) {
									e.preventDefault();
									const textarea = popoverRef.current?.querySelector("textarea") as
										| HTMLTextAreaElement
										| null
										| undefined;
									if (textarea) {
										textarea.focus();
									} else {
										setNotesOpen(true);
										// Wait for the next tick for the textarea to be rendered
										setTimeout(() => {
											popoverRef.current?.querySelector("textarea")?.focus();
										}, 0);
									}
								}

								if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && (e.metaKey || e.altKey || e.ctrlKey)) {
									e.preventDefault();
									attemptSave(localHours, localNotes, localDiscipline);
									setNotesOpen(false);

									const rowEl = e.currentTarget.closest("tr");
									if (rowEl) {
										const inputs = Array.from(
											rowEl.querySelectorAll('input[data-time-entry-hours="true"]'),
										) as HTMLInputElement[];
										const myInput = e.currentTarget.querySelector(
											'input[data-time-entry-hours="true"]',
										) as HTMLInputElement;
										const currentIndex = inputs.indexOf(myInput);

										if (currentIndex !== -1) {
											const nextIndex = e.key === "ArrowLeft" ? currentIndex - 1 : currentIndex + 1;
											if (nextIndex >= 0 && nextIndex < inputs.length) {
												const nextInput = inputs[nextIndex];
												nextInput.focus();
												nextInput.select();
											} else {
												(document.activeElement as HTMLElement)?.blur();
											}
										}
									}
								}

								if (e.key === "Enter" && !inPopover) {
									e.preventDefault();
									attemptSave(localHours, localNotes, localDiscipline);
									setNotesOpen(false);
									(document.activeElement as HTMLElement)?.blur();
								}

								if (e.key === "Escape") {
									setNotesOpen(false);
									(document.activeElement as HTMLElement)?.blur();
								}
							}}
							ref={cellRef}
						>
							{showAddTrigger ? (
								<button
									aria-label={t("addHours")}
									className="flex h-7 w-full items-center justify-center rounded-md text-muted-foreground/35 transition-colors hover:bg-accent hover:text-muted-foreground lg:h-9"
									onClick={() => setNotesOpen(true)}
									type="button"
								>
									<Plus className="size-3.5" />
								</button>
							) : (
								<NumberStepper
									allowEmpty
									disabled={entry?.billed}
									className="h-7 w-full lg:h-9"
									data-time-entry-hours="true"
									inputClassName="text-center text-xs lg:text-sm"
									inputValue={displayValue}
									max={24}
									min={0}
									onChange={(value) => setLocalHours(String(value))}
									onFocus={(e) => {
										e.target.select();
										setNotesOpen(true);
									}}
									onInputValueChange={(value) => setLocalHours(value)}
									showButtons={false}
									step={0.25}
									stepLarge={1}
									value={Number.parseFloat(displayValue) || 0}
								/>
							)}

							{hasNotes ? (
								<Button
									className="absolute -top-1 -right-1 z-10 h-5 w-5 p-0 hover:bg-primary/20"
									onClick={(e) => {
										e.stopPropagation();
										setNotesOpen(true);
									}}
									size="icon"
									variant="ghost"
								>
									<div className="h-1.5 w-1.5 rounded-full bg-primary" />
								</Button>
							) : null}

							{/* Detail panel (notes + discipline + move/delete) */}
							{notesOpen && panelPos
								? createPortal(
										<div className="wizards-ui wizards-portal">
											<div
												className="notes-popover fixed z-50 max-h-[min(500px,calc(100dvh-1rem))] w-80 overflow-y-auto rounded-md border bg-background p-3 text-foreground shadow-md"
												ref={popoverRef}
												style={{
													left: panelPos.left,
													top: panelPos.top,
													transform: panelPos.openUp ? "translate(-50%, -100%)" : "translateX(-50%)",
												}}
											>
												<NotesPopover
													disciplines={ctx.disciplines}
													entry={entry}
													hoursInput={localHours}
													notesDisciplineOpen={disciplinePickerOpen}
													notesEntryDiscipline={localDiscipline}
													notesInput={localNotes}
													onClose={() => {
														setNotesOpen(false);
														setLocalNotes(entry?.notes ?? "");
														setLocalHours(entry?.hours == null ? "" : String(entry.hours));
														setLocalDiscipline(
															disciplinePickerValue(entry?.discipline ?? row.discipline),
														);
													}}
													onDelete={() => {
														setNotesOpen(false);
														onDelete();
													}}
													onMove={() => entry && ctx.onOpenMoveMode(entry)}
													onSave={() => {
														skipBlurSaveRef.current = true;
														attemptSave(localHours, localNotes, localDiscipline);
														setNotesOpen(false);
													}}
													setHoursInput={setLocalHours}
													setNotesDisciplineOpen={setDisciplinePickerOpen}
													setNotesEntryDiscipline={setLocalDiscipline}
													setNotesInput={setLocalNotes}
												/>
											</div>
										</div>,
										document.body,
									)
								: null}

							{/* Move entry modal dialog */}
							<Dialog
								onOpenChange={(open) => {
									if (!open) {
										ctx.setMoveMode(null);
									}
								}}
								open={ctx.moveMode === entry?.id}
							>
								<DialogContent className="gap-0 p-0 sm:max-w-[420px]">
									<DialogHeader className="sr-only">
										<DialogTitle>{t("moveEntry")}</DialogTitle>
									</DialogHeader>
									{ctx.moveMode === entry?.id ? (
										<div className="p-4">
											<MoveEntryDialog
												allProjects={ctx.allProjects}
												disciplines={ctx.disciplines}
												moveDate={ctx.moveDate}
												moveDiscipline={ctx.moveDiscipline}
												movePhase={ctx.movePhase}
												movePhases={ctx.movePhases}
												moveProject={ctx.moveProject}
												moveProjectComboOpen={ctx.moveProjectComboOpen}
												moveTask={ctx.moveTask}
												moveTasks={ctx.moveTasks}
												moveUser={ctx.moveUser}
												onCancel={() => ctx.setMoveMode(null)}
												onMove={async () => {
													if (entry) {
														await ctx.onMoveEntry(entry);
													}
													ctx.setMoveMode(null);
												}}
												projectSelectionEnabled={ctx.projectSelectionEnabled}
												setMoveDate={ctx.setMoveDate}
												setMoveDiscipline={ctx.setMoveDiscipline}
												setMovePhase={ctx.setMovePhase}
												setMoveProject={ctx.setMoveProject}
												setMoveProjectComboOpen={ctx.setMoveProjectComboOpen}
												setMoveTask={ctx.setMoveTask}
												setMoveUser={ctx.setMoveUser}
												showUserSelect={ctx.showUserSelect}
												users={ctx.users}
											/>
										</div>
									) : null}
								</DialogContent>
							</Dialog>
						</div>
					</TooltipTrigger>
					{hasNotes ? (
						<TooltipContent className="max-w-xs">
							<p className="text-xs">{localNotes}</p>
						</TooltipContent>
					) : null}
				</Tooltip>
			</TooltipProvider>
		</td>
	);
}
