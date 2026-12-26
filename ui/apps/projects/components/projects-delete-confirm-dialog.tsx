import { useEffect, useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Checkbox } from "../../../ui-core/components/ui/checkbox.tsx";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../../../ui-core/components/ui/dialog.tsx";
import { Label } from "../../../ui-core/components/ui/label.tsx";
import { useProjectTaskCounts } from "../queries.ts";

export interface ProjectsDeleteConfirmDialogProps {
	isDeleting?: boolean;
	onClose: () => void;
	onConfirm: (options: { deleteTasks: boolean }) => Promise<void>;
	open: boolean;
	/** When deleting a single project, used to show linked task count */
	projectId?: string | null;
	selectedCount?: number;
}

export function ProjectsDeleteConfirmDialog({
	open,
	onClose,
	onConfirm,
	projectId,
	selectedCount = 1,
	isDeleting = false,
}: ProjectsDeleteConfirmDialogProps) {
	const { t } = useTranslation("projects");
	const [deleteTasks, setDeleteTasks] = useState(false);
	const [pending, setPending] = useState(false);

	const isBulk = selectedCount > 1;
	const { data: counts } = useProjectTaskCounts(open && !isBulk ? (projectId ?? null) : null);
	const taskCount = counts && Object.values(counts).reduce<number>((sum, n) => sum + (n ?? 0), 0);
	const showTaskCheckbox = isBulk || taskCount !== 0;
	const busy = isDeleting || pending;

	useEffect(() => {
		if (!open) {
			setDeleteTasks(false);
			setPending(false);
		}
	}, [open]);

	const handleConfirm = async () => {
		setPending(true);
		try {
			await onConfirm({ deleteTasks });
			onClose();
		} finally {
			setPending(false);
		}
	};

	const title = isBulk
		? t("deleteSelectedConfirm", {
				count: selectedCount,
			})
		: t("deleteProjectConfirm");

	const description = isBulk ? t("deleteSelectedConfirmDescription") : t("deleteProjectConfirmDescription");

	const taskCheckboxLabel = isBulk
		? t("deleteProjectAlsoDeleteTasksBulk")
		: taskCount && taskCount > 0
			? t("deleteProjectAlsoDeleteTasks", {
					count: taskCount,
				})
			: t("deleteProjectAlsoDeleteTasksGeneric");

	return (
		<Dialog
			onOpenChange={(next) => {
				if (next || busy) {
					return;
				}
				onClose();
			}}
			open={open}
		>
			<DialogContent onClick={(e) => e.stopPropagation()} showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>
				{showTaskCheckbox ? (
					<div className="flex items-start gap-2">
						<Checkbox
							checked={deleteTasks}
							disabled={busy}
							id="delete-project-tasks"
							onCheckedChange={(checked) => setDeleteTasks(checked === true)}
						/>
						<Label className="cursor-pointer font-normal leading-snug" htmlFor="delete-project-tasks">
							{taskCheckboxLabel}
						</Label>
					</div>
				) : null}
				<DialogFooter>
					<Button disabled={busy} onClick={onClose} type="button" variant="outline">
						{t("cancel")}
					</Button>
					<Button
						className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
						disabled={busy}
						onClick={() => void handleConfirm()}
						type="button"
						variant="destructive"
					>
						{busy ? t("deleting") : t("delete")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
