import { ImageIcon } from "lucide-react";
import { useState } from "react";
import type { Cover } from "../../../covers/cover.ts";
import { CoverBand } from "../../../covers/ui/cover-band.tsx";
import { CoverDialog } from "../../../covers/ui/cover-dialog.tsx";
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
import type { TeamMemberCatalogRow } from "../../tasks/people.ts";
import type { ProjectListItem, ProjectTeamMemberRow } from "../api.ts";
import type { ProjectTabMeta } from "../hooks/use-project-tabs.ts";
import { useCoverPicture } from "../queries.ts";
import type { ProjectClientSelection } from "./project-client-settings-section.tsx";
import { ProjectSubNav } from "./project-sub-nav.tsx";
import { ProjectTeamHeaderButton } from "./project-team-header-button.tsx";

interface ProjectDetailHeaderProps {
	/** Absent: the client line is read-only. */
	onClientChange?: (next: ProjectClientSelection) => void;
	onConfigureClick?: () => void;
	/** Absent: the cover is read-only (no add / change / remove). */
	onCoverChange?: (cover: Cover | null) => void;
	/** Keeps a picture and makes it the cover. */
	onCoverUpload?: (file: File) => Promise<void>;
	/** Absent: the subtitle is read-only. `null` clears it. */
	onSubtitleChange?: (next: string | null) => void;
	/** Tasks not done yet — the count on the cover. */
	openTaskCount: number;
	project: Pick<ProjectListItem, "client_id" | "client_name" | "cover" | "id" | "subtitle" | "title"> & {
		project_team: ProjectTeamMemberRow[];
	};
	/** Whom the team can be made of; `null` without the contacts app (no faces). */
	team: {
		catalog: TeamMemberCatalogRow[];
		editable: boolean;
	} | null;
	visibleTabs: ProjectTabMeta[];
	/** Full-width tools (the Gantt) get the wide header. */
	wide?: boolean;
}

/**
 * Project detail header: the client line as the eyebrow, the inline-editable
 * title with its subtitle, the team's avatars on the right, and the
 * section tabs underneath. `5xl` on the reading tabs — wider
 * than their `3xl` content column, so the header frames the page — and `6xl`
 * (not stretched) on full-width tools.
 *
 * With a cover the title block and the tabs sit on it as one picture from edge to
 * edge (client, title, open tasks, sections); without one the head has "Add cover" beside the title on hover.
 */
export function ProjectDetailHeader({
	project,
	visibleTabs,
	onConfigureClick,
	onCoverChange,
	onCoverUpload,
	openTaskCount,
	onSubtitleChange,
	onClientChange,
	team,
	wide = false,
}: ProjectDetailHeaderProps) {
	const { t } = useTranslation("projects");
	const [coverDialogOpen, setCoverDialogOpen] = useState(false);
	const picture = useCoverPicture(project.cover);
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
	// The team's faces (with the contacts app); a click edits the team in place.
	const teamButton = team ? (
		<ProjectTeamHeaderButton
			catalog={team.catalog}
			editable={team.editable}
			projectId={project.id}
			projectTeamMembers={project.project_team}
			revealClassName="group-hover/header:opacity-100"
		/>
	) : null;
	const tabs = <ProjectSubNav onConfigureClick={onConfigureClick} visibleTabs={visibleTabs} />;
	const coverTabs = <ProjectSubNav onConfigureClick={onConfigureClick} onCover visibleTabs={visibleTabs} />;
	// Under the title: set, it reads as text; unset, "Add subtitle…" shows on
	// header hover.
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
	const title = onSubtitleChange ? (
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

	if (project.cover) {
		return (
			<Band className="group/header border-b-0">
				<CoverBand
					cover={project.cover}
					editable={Boolean(onCoverChange)}
					header={
						<>
							<div className="flex items-end justify-between gap-4 px-4 pt-5 pb-2">
								<div className="min-w-0">
									<div className="min-w-0 text-sm opacity-80">{clientLine}</div>
									<h1 className="min-w-0 font-heading font-semibold text-[28px] leading-9 tracking-tight">
										{title}
									</h1>
									<div className="mt-0.5 min-w-0 text-[15px] opacity-90">{subtitleLine}</div>
								</div>
								<span className="shrink-0 font-medium text-sm opacity-90">
									{t("cover.openTasks", { count: openTaskCount })}
								</span>
							</div>
							{/* The tabs close the cover: title, then the sections of the
                    same project, one card. 1px below
                    so the band's clipping leaves the active underline whole. */}
							<div className="flex items-end px-1 pb-px">{coverTabs}</div>
						</>
					}
					minHeight={220}
					onChange={onCoverChange}
					onUpload={onCoverUpload}
					picture={picture}
					topRight={teamButton}
				/>
			</Band>
		);
	}

	return (
		<>
			{onCoverChange ? (
				<CoverDialog
					currentCover={null}
					onApplyCover={onCoverChange}
					onOpenChange={setCoverDialogOpen}
					open={coverDialogOpen}
					onUpload={onCoverUpload}
				/>
			) : null}
			<DetailPageHeader
				belowStrip={tabs}
				className="group/header"
				containerClassName={DOC_SIDEBAR_WIDTH_TRANSITION_CLASS}
				description={subtitleLine}
				eyebrow={clientLine}
				maxWidth={wide ? "6xl" : "5xl"}
				status={
					<div className="flex items-center gap-2">
						{onCoverChange ? (
							<Button
								className="h-7 gap-1.5 px-2.5 text-muted-foreground/70 text-xs opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/header:opacity-100"
								onClick={() => setCoverDialogOpen(true)}
								size="sm"
								type="button"
								variant="ghost"
							>
								<ImageIcon aria-hidden className="size-3.5" />
								{t("covers.add_cover_hint", { ns: "common" })}
							</Button>
						) : null}
						{teamButton}
					</div>
				}
				title={title}
			/>
		</>
	);
}
