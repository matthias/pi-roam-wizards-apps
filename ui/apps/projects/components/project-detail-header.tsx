import { FolderPlus } from "lucide-react";
import { Band } from "../../../platform/band.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { LiveText, TITLE_IN_PLACE } from "../../../platform/live-text.tsx";
import { isThere } from "../../../platform/records.ts";
import { DetailPageHeader } from "../../../ui-core/components/layout/detail-page-header.tsx";
import { DOC_SIDEBAR_WIDTH_TRANSITION_CLASS } from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { EditableText } from "../../../ui-core/components/ui/editable-text.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { ClientLine } from "../../contacts/components/client-line.tsx";
import type { ProjectListItem } from "../api.ts";
import type { ProjectClientSelection } from "./project-client-settings-section.tsx";

interface ProjectDetailHeaderProps {
	/** Absent: the client line is read-only. */
	onClientChange?: (next: ProjectClientSelection) => void;
	/** Makes its project in Pi; absent: it has one, or none can be made here. */
	onMakeInPi?: () => void;
	/** Absent: the title and the subtitle are read-only. `null` clears the subtitle. */
	onSubtitleChange?: (next: string | null) => void;
	project: ProjectListItem;
	wide?: boolean;
}

/** The project's client, its title and what it is about. The name of a project in Pi is changed there. */
export function ProjectDetailHeader({
	project,
	onSubtitleChange,
	onClientChange,
	onMakeInPi,
	wide = false,
}: ProjectDetailHeaderProps) {
	const { t } = useTranslation("projects");
	const clientLine = isThere("contacts") ? (
		<ClientLine
			className={cn(
				!project.client_name &&
					"opacity-0 focus-within:opacity-100 group-hover/header:opacity-60 pointer-coarse:opacity-60",
			)}
			clientId={project.client_id}
			name={project.client_name}
			none={t("detail.clientInfo.addLink")}
			onChange={onClientChange && ((client_id, client_name) => onClientChange({ client_id, client_name }))}
		/>
	) : null;
	const subtitle = project.subtitle?.trim() || null;
	const subtitleLine = onSubtitleChange ? (
		<EditableText
			aria-label={t("detail.subtitle.label")}
			as="p"
			className={cn(
				"min-w-0 transition-opacity",
				!subtitle && "opacity-0 focus:opacity-100 group-hover/header:opacity-60",
			)}
			onSave={(next: string) => {
				const value = next.trim() || null;
				if (value !== subtitle) {
					onSubtitleChange(value);
				}
			}}
			placeholder={t("detail.subtitle.add")}
			value={subtitle ?? ""}
			variant="plain"
		/>
	) : subtitle ? (
		<p className="truncate">{subtitle}</p>
	) : null;
	const title =
		onSubtitleChange && !project.pi_place ? (
			<LiveText
				className={TITLE_IN_PLACE}
				entity="project"
				field="title"
				fits={(text) => text.trim() !== ""}
				id={project.id}
				label={t("detail.editTitleLabel")}
				value={project.title}
			/>
		) : (
			project.title
		);

	return (
		<>
			<DetailPageHeader
				className="group/header"
				containerClassName={DOC_SIDEBAR_WIDTH_TRANSITION_CLASS}
				description={subtitleLine}
				eyebrow={clientLine}
				maxWidth={wide ? "6xl" : "3xl"}
				title={title}
			/>
			{project.pi_place ? null : (
				<Band className="px-page pb-3">
					<div
						className={cn(
							"flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/60 px-4 py-3 text-sm",
							wide ? "max-w-6xl" : "max-w-3xl",
						)}
					>
						<p className="text-muted-foreground">{t("pi.none")}</p>
						{onMakeInPi ? (
							<Button onClick={onMakeInPi} size="sm" variant="outline">
								<FolderPlus className="mr-1.5 size-3.5" />
								{t("pi.make")}
							</Button>
						) : null}
					</div>
				</Band>
			)}
		</>
	);
}
