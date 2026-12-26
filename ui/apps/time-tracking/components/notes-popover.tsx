import { ArrowRightLeft, Check, Tag, Trash2 } from "lucide-react";
import { useTranslation } from "../../../platform/i18n.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "../../../ui-core/components/ui/command.tsx";
import { NumberStepper } from "../../../ui-core/components/ui/number-stepper.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../../ui-core/components/ui/popover.tsx";
import { normalizeDiscipline, UNSPECIFIED_PICKER_VALUE } from "../lib/discipline.ts";
import type { Discipline } from "./types.ts";

// Inline chip-chooser styling, matching the tasks "New Task" dialog pills.
const pillClass =
	"inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs hover:bg-accent/50 transition-colors cursor-pointer";

interface NotesPopoverProps {
	disciplines: Discipline[];
	entry: { id: string } | undefined;
	hoursInput: string;
	notesDisciplineOpen: boolean;
	notesEntryDiscipline: string;
	notesInput: string;
	onClose: () => void;
	onDelete: () => void;
	onMove: () => void;
	onSave: () => void;
	setHoursInput: (hours: string) => void;
	setNotesDisciplineOpen: (open: boolean) => void;
	setNotesEntryDiscipline: (discipline: string) => void;
	setNotesInput: (notes: string) => void;
}

export function NotesPopover({
	hoursInput,
	setHoursInput,
	notesInput,
	setNotesInput,
	notesEntryDiscipline,
	setNotesEntryDiscipline,
	notesDisciplineOpen,
	setNotesDisciplineOpen,
	disciplines,
	entry,
	onSave,
	onDelete,
	onMove,
	onClose,
}: NotesPopoverProps) {
	const { t } = useTranslation("time-tracking");

	const hasNamedDiscipline = Boolean(normalizeDiscipline(notesEntryDiscipline));
	const selectedDiscipline = hasNamedDiscipline
		? disciplines.find((discipline) => discipline.name === notesEntryDiscipline)
		: undefined;

	return (
		<div className="space-y-2">
			<div className="flex items-center gap-2">
				<label className="shrink-0 text-muted-foreground text-xs">{t("hours")}</label>
				<NumberStepper
					allowEmpty
					className="h-8 w-28"
					data-time-entry-hours="true"
					inputClassName="text-center text-sm"
					inputValue={hoursInput}
					max={24}
					min={0}
					onChange={(value) => setHoursInput(String(value))}
					onInputValueChange={setHoursInput}
					onKeyDown={(e) => {
						if (e.key === "Enter") {
							e.preventDefault();
							onSave();
						}
					}}
					showButtons={false}
					step={0.25}
					stepLarge={1}
					value={Number.parseFloat(hoursInput.replace(",", ".")) || 0}
				/>
			</div>
			<textarea
				className="min-h-[88px] w-full resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground/50"
				onChange={(e) => setNotesInput(e.target.value)}
				onKeyDown={(e) => {
					if (e.key === "Enter" && !e.shiftKey) {
						e.preventDefault();
						onSave();
					} else if (e.key === "Escape") {
						e.preventDefault();
						onClose();
					}
				}}
				placeholder={t("notesPlaceholder")}
				value={notesInput}
			/>
			<div className="flex items-center justify-between gap-2 border-t pt-2">
				<Popover modal onOpenChange={setNotesDisciplineOpen} open={notesDisciplineOpen}>
					<PopoverTrigger asChild>
						<button className={pillClass} type="button">
							<Tag className="h-3 w-3 text-muted-foreground" />
							{selectedDiscipline && hasNamedDiscipline ? (
								<span className="max-w-[160px] truncate">
									{selectedDiscipline.name} ({selectedDiscipline.short})
								</span>
							) : (
								<span>{t("general")}</span>
							)}
						</button>
					</PopoverTrigger>
					<PopoverContent align="start" className="notes-popover w-56 p-0">
						<Command>
							<CommandInput className="text-xs" placeholder={t("disciplineOptional")} />
							<CommandList>
								<CommandEmpty className="py-3 text-center text-muted-foreground text-xs">
									{t("none")}
								</CommandEmpty>
								<CommandGroup>
									<CommandItem
										onSelect={() => {
											setNotesEntryDiscipline(UNSPECIFIED_PICKER_VALUE);
											setNotesDisciplineOpen(false);
										}}
										value={`${t("none")} ${t("general")}`}
									>
										<span className="flex-1 text-xs">— {t("none")}</span>
										{hasNamedDiscipline ? null : <Check className="h-3.5 w-3.5" />}
									</CommandItem>
									{disciplines.map((discipline) => {
										const isSelected = notesEntryDiscipline === discipline.name;
										return (
											<CommandItem
												key={discipline.name}
												onSelect={() => {
													setNotesEntryDiscipline(discipline.name);
													setNotesDisciplineOpen(false);
												}}
												value={`${discipline.name} ${discipline.short}`}
											>
												<span className="flex-1 text-xs">
													{discipline.name}{" "}
													<span className="text-muted-foreground">({discipline.short})</span>
												</span>
												{isSelected ? <Check className="h-3.5 w-3.5" /> : null}
											</CommandItem>
										);
									})}
								</CommandGroup>
							</CommandList>
						</Command>
					</PopoverContent>
				</Popover>

				{entry ? (
					<div className="flex gap-1">
						<Button
							aria-label={t("deleteEntry")}
							title={t("deleteEntry")}
							className="h-7 w-7 p-0"
							onClick={onDelete}
							size="sm"
							variant="destructive"
						>
							<Trash2 className="h-3 w-3" />
						</Button>
						<Button
							aria-label={t("moveEntry")}
							title={t("moveEntry")}
							className="h-7 w-7 p-0"
							onClick={onMove}
							size="sm"
							variant="outline"
						>
							<ArrowRightLeft className="h-3 w-3" />
						</Button>
					</div>
				) : null}
			</div>
			<p className="pt-2 text-muted-foreground text-xxs">{t("notesHotkeys")}</p>
		</div>
	);
}
