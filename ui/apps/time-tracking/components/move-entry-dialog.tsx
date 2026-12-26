import { format, parseISO } from "date-fns";
import { Check, ChevronsUpDown } from "lucide-react";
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
import { DatePicker } from "../../../ui-core/components/ui/date-picker.tsx";
import { Label } from "../../../ui-core/components/ui/label.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../../ui-core/components/ui/popover.tsx";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../../../ui-core/components/ui/select.tsx";
import type { Option, ProjectOption, TeamMemberOption } from "../api.ts";
import { UNSPECIFIED_PICKER_VALUE } from "../lib/discipline.ts";
import type { Discipline } from "./types.ts";

interface MoveEntryDialogProps {
	allProjects: ProjectOption[];
	disciplines: Discipline[];
	moveDate: Date;
	moveDiscipline: string;
	movePhase: string;
	movePhases: Option[];
	moveProject: string;
	moveProjectComboOpen: boolean;
	moveTask: string;
	moveTasks: Option[];
	moveUser: string;
	onCancel: () => void;
	onMove: () => void;
	projectSelectionEnabled: boolean;
	setMoveDate: (date: Date) => void;
	setMoveDiscipline: (discipline: string) => void;
	setMovePhase: (phaseId: string) => void;
	setMoveProject: (projectId: string) => void;
	setMoveProjectComboOpen: (open: boolean) => void;
	setMoveTask: (taskId: string) => void;
	setMoveUser: (userId: string) => void;
	showUserSelect: boolean;
	users: TeamMemberOption[];
}

export function MoveEntryDialog({
	moveDate,
	setMoveDate,
	moveProject,
	setMoveProject,
	movePhase,
	setMovePhase,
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
	allProjects,
	disciplines,
	users,
	showUserSelect,
	projectSelectionEnabled,
	onCancel,
	onMove,
}: MoveEntryDialogProps) {
	const { t } = useTranslation("time-tracking");
	const selectedProject = allProjects.find((project) => project.id === moveProject);
	const selectedProjectLabel = selectedProject
		? `${selectedProject.client_name ?? t("manual")} / ${selectedProject.title}`
		: t("selectProject");

	return (
		<div className="space-y-3">
			<h4 className="font-semibold text-sm">{t("moveEntry")}</h4>

			<div className="space-y-1.5">
				<Label className="text-xs">{t("date")}</Label>
				<DatePicker
					className="w-full"
					onChange={(next) => {
						if (next) {
							setMoveDate(parseISO(next));
						}
					}}
					value={format(moveDate, "yyyy-MM-dd")}
				/>
			</div>

			{projectSelectionEnabled ? (
				<>
					<div className="space-y-1.5">
						<Label className="text-xs">{t("project")}</Label>
						<Popover onOpenChange={setMoveProjectComboOpen} open={moveProjectComboOpen}>
							<PopoverTrigger asChild>
								<Button
									className="h-8 min-h-8 w-full min-w-0 justify-between rounded-[4px] font-normal text-xs"
									role="combobox"
									variant="outline"
								>
									<span className="min-w-0 flex-1 truncate text-left">
										{moveProject ? selectedProjectLabel : t("selectProject")}
									</span>
									<ChevronsUpDown className="ml-2 h-3 w-3 shrink-0 opacity-50" />
								</Button>
							</PopoverTrigger>
							<PopoverContent align="start" className="w-80 p-0">
								<Command>
									<CommandInput className="h-8 text-xs" placeholder={t("searchProjects")} />
									<CommandList>
										<CommandEmpty className="py-2 text-xs">{t("noProjectFound")}</CommandEmpty>
										<CommandGroup>
											{allProjects.map((project) => (
												<CommandItem
													className="text-xs"
													key={project.id}
													onSelect={() => {
														setMoveProject(project.id);
														setMoveProjectComboOpen(false);
													}}
													value={`${project.client_name ?? ""} ${project.title}`}
												>
													<Check
														className={`mr-2 h-3 w-3 shrink-0 ${moveProject === project.id ? "opacity-100" : "opacity-0"}`}
													/>
													<span className="min-w-0 truncate">
														{project.client_name ?? t("manual")} / {project.title}
													</span>
												</CommandItem>
											))}
										</CommandGroup>
									</CommandList>
								</Command>
							</PopoverContent>
						</Popover>
					</div>

					{moveProject ? (
						<div className="space-y-1.5">
							<Label className="text-xs">{t("phaseOptional")}</Label>
							<Select onValueChange={setMovePhase} value={movePhase}>
								<SelectTrigger className="h-8 text-xs">
									<SelectValue placeholder={t("phaseOptional")} />
								</SelectTrigger>
								<SelectContent>
									<SelectItem className="text-xs" value="general">
										{t("general")}
									</SelectItem>
									{movePhases.map((phase) => (
										<SelectItem className="text-xs" key={phase.id} value={phase.id}>
											{phase.title}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					) : null}

					{movePhase && movePhase !== "general" && moveTasks.length > 0 ? (
						<div className="space-y-1.5">
							<Label className="text-xs">{t("taskOptional")}</Label>
							<Select onValueChange={setMoveTask} value={moveTask}>
								<SelectTrigger className="h-8 text-xs">
									<SelectValue placeholder={t("taskOptional")} />
								</SelectTrigger>
								<SelectContent>
									{moveTasks.map((task) => (
										<SelectItem className="text-xs" key={task.id} value={task.id}>
											{task.title}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					) : null}
				</>
			) : null}

			<div className="space-y-1.5">
				<Label className="text-xs">{t("discipline")}</Label>
				<Select onValueChange={setMoveDiscipline} value={moveDiscipline}>
					<SelectTrigger className="h-8 text-xs">
						<SelectValue placeholder={t("discipline")} />
					</SelectTrigger>
					<SelectContent>
						<SelectItem className="text-xs" value={UNSPECIFIED_PICKER_VALUE}>
							— {t("none")}
						</SelectItem>
						{disciplines.map((discipline) => (
							<SelectItem className="text-xs" key={discipline.name} value={discipline.name}>
								{discipline.name} ({discipline.short})
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>

			{showUserSelect ? (
				<div className="space-y-1.5">
					<Label className="text-xs">{t("user")}</Label>
					<Select onValueChange={setMoveUser} value={moveUser}>
						<SelectTrigger className="h-8 text-xs">
							<SelectValue placeholder={t("selectUser")} />
						</SelectTrigger>
						<SelectContent>
							{users.map((user) => (
								<SelectItem className="text-xs" key={user.id} value={user.id}>
									{user.full_name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			) : null}

			<div className="flex justify-end gap-2">
				<Button className="h-7 text-xs" onClick={onCancel} size="sm" variant="outline">
					{t("close")}
				</Button>
				<Button className="h-7 text-xs" onClick={onMove} size="sm">
					{t("move")}
				</Button>
			</div>
		</div>
	);
}
