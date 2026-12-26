import { FolderKanban, Maximize2, MoreVertical, Trash2, X } from "lucide-react";
import { useTranslation } from "../../../platform/i18n.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../../../ui-core/components/ui/dropdown-menu.tsx";
import { SidePanelHeader, SidePanelTitle } from "../../../ui-core/components/ui/side-panel.tsx";

interface ProjectPanelHeaderProps {
	onClose: () => void;
	onDelete?: () => void;
	/** Opens what the panel shows on its own page. */
	onExpand?: () => void;
	projectName?: string;
	title: string;
}

/** The top of a side panel of a project: which project, and what can be done with what is open. */
export function ProjectPanelHeader({ onClose, onDelete, onExpand, projectName, title }: ProjectPanelHeaderProps) {
	const { t } = useTranslation("projects");
	return (
		<SidePanelHeader className="flex flex-row items-center gap-2 border-b px-2 py-1.5">
			<SidePanelTitle className="sr-only">{title}</SidePanelTitle>
			<span className="inline-flex min-w-0 flex-1 items-center gap-1.5 px-1 font-medium text-muted-foreground text-xs">
				<FolderKanban className="h-3 w-3 shrink-0" />
				<span className="truncate">{projectName}</span>
			</span>
			<div className="flex shrink-0 items-center gap-0.5">
				{onDelete ? (
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button aria-label={t("detail.panel.actions")} size="icon-sm" type="button" variant="ghost">
								<MoreVertical className="h-4 w-4" />
							</Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							<DropdownMenuItem className="text-destructive focus:text-destructive" onClick={onDelete}>
								<Trash2 className="mr-2 h-4 w-4" />
								{t("delete")}
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				) : null}
				{onExpand ? (
					<Button
						aria-label={t("detail.panel.expand")}
						onClick={onExpand}
						size="icon-sm"
						type="button"
						variant="ghost"
					>
						<Maximize2 className="h-4 w-4" />
					</Button>
				) : null}
				<Button aria-label={t("detail.panel.close")} onClick={onClose} size="icon-sm" type="button" variant="ghost">
					<X className="h-4 w-4" />
				</Button>
			</div>
		</SidePanelHeader>
	);
}
