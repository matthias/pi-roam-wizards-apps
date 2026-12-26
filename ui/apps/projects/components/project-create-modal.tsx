import { useEffect, useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { recordsOf } from "../../../platform/records.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { DatePicker } from "../../../ui-core/components/ui/date-picker.tsx";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../../../ui-core/components/ui/dialog.tsx";
import { Input } from "../../../ui-core/components/ui/input.tsx";
import { Label } from "../../../ui-core/components/ui/label.tsx";
import { Switch } from "../../../ui-core/components/ui/switch.tsx";
import { ContactChooser } from "../../contacts/components/contact-chooser.tsx";
import { createProject } from "../api.ts";

interface ProjectCreateModalProps {
	onCreated: (id: string) => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}

export function ProjectCreateModal({ open, onOpenChange, onCreated }: ProjectCreateModalProps) {
	const { t } = useTranslation("projects");
	const [title, setTitle] = useState("");
	const [submitting, setSubmitting] = useState(false);
	const [titleError, setTitleError] = useState<string | null>(null);
	const [submitError, setSubmitError] = useState<string | null>(null);
	const [clientId, setClientId] = useState<string | null>(null);
	// Without a time plan a project is a room for notes and tasks.
	const [timeplanEnabled, setTimeplanEnabled] = useState(false);
	const [startDate, setStartDate] = useState("");
	const [endDate, setEndDate] = useState("");

	useEffect(() => {
		if (!open) {
			return;
		}
		setTitle("");
		setTitleError(null);
		setSubmitError(null);
		setClientId(null);
		setTimeplanEnabled(false);
		setStartDate("");
		setEndDate("");
	}, [open]);

	const handleSubmit = async (event: { preventDefault: () => void }) => {
		event.preventDefault();
		if (!title.trim()) {
			setTitleError(t("create.titleRequired"));
			return;
		}
		setSubmitting(true);
		setSubmitError(null);
		try {
			const { id } = await createProject({
				title: title.trim(),
				client_id: clientId,
				timeplan_enabled: timeplanEnabled,
				start_date: (timeplanEnabled && startDate) || null,
				end_date: (timeplanEnabled && endDate) || null,
			});
			onOpenChange(false);
			onCreated(id);
		} catch (error) {
			setSubmitError(error instanceof Error ? error.message : t("create.createFailed"));
		} finally {
			setSubmitting(false);
		}
	};

	const dialogDescriptionId = "project-create-dialog-description";

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent aria-describedby={dialogDescriptionId} className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle>{t("create.title")}</DialogTitle>
					<DialogDescription className="sr-only" id={dialogDescriptionId}>
						{t("create.title")}
					</DialogDescription>
				</DialogHeader>
				<form className="space-y-4" onSubmit={handleSubmit}>
					<div>
						<Label htmlFor="title">{t("create.projectTitle")}</Label>
						<Input
							aria-describedby={titleError ? "title-error" : undefined}
							aria-invalid={!!titleError}
							className={`mt-1 ${titleError ? "border-red-500" : ""}`}
							id="title"
							onChange={(e) => {
								setTitle(e.target.value);
								if (titleError) {
									setTitleError(null);
								}
							}}
							onFocus={() => setTitleError(null)}
							placeholder={t("create.projectTitle")}
							required
							value={title}
						/>
						{titleError && (
							<p className="mt-1 text-red-600 text-sm" id="title-error" role="alert">
								{titleError}
							</p>
						)}
					</div>

					{recordsOf("contacts") ? (
						<div>
							<Label htmlFor="project-client">{t("create.client")}</Label>
							<ContactChooser
								className="mt-1"
								id="project-client"
								none={t("create.noClient")}
								onChange={setClientId}
								placeholder={t("create.clientOptional")}
								value={clientId}
							/>
						</div>
					) : null}

					<div className="space-y-4">
						<div className="flex items-center justify-between gap-4">
							<Label htmlFor="timeplan-enabled">{t("create.timeplan.enable")}</Label>
							<Switch checked={timeplanEnabled} id="timeplan-enabled" onCheckedChange={setTimeplanEnabled} />
						</div>
						{timeplanEnabled && (
							<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
								<div>
									<Label>{t("create.timeplan.startDate")}</Label>
									<DatePicker
										className="mt-1 w-full"
										onChange={(next) => setStartDate(next ?? "")}
										value={startDate || null}
									/>
								</div>
								<div>
									<Label>{t("create.timeplan.endDate")}</Label>
									<DatePicker
										className="mt-1 w-full"
										onChange={(next) => setEndDate(next ?? "")}
										value={endDate || null}
									/>
								</div>
							</div>
						)}
					</div>

					{submitError && (
						<p className="text-red-600 text-sm" role="alert">
							{submitError}
						</p>
					)}
					<DialogFooter>
						<Button onClick={() => onOpenChange(false)} type="button" variant="outline">
							{t("create.cancel")}
						</Button>
						<Button disabled={submitting} type="submit">
							{t("create.create")}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
