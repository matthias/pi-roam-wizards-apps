import { Users } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { AvatarStack } from "../../../ui-core/components/layout/shell/avatar-stack.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../../ui-core/components/ui/popover.tsx";
import { cn } from "../../../ui-core/utils.ts";
import type { TeamMemberCatalogRow } from "../../tasks/people.ts";
import type { ProjectTeamMemberRow } from "../api.ts";
import { teamProfiles } from "../lib/project-display-members.ts";
import { ProjectTeamMembersSection } from "./project-team-members-section.tsx";

/**
 * The project team in the header: the members' avatars, and a click opens the
 * team editor in place (add, roles, remove). With nobody on the team, an
 * empty-team icon waits for the caller's hover group (`revealClassName`).
 */
export function ProjectTeamHeaderButton({
	catalog,
	editable,
	projectId,
	projectTeamMembers,
	revealClassName,
}: {
	catalog: TeamMemberCatalogRow[];
	editable: boolean;
	projectId: string;
	projectTeamMembers: ProjectTeamMemberRow[];
	revealClassName: string;
}) {
	const { t } = useTranslation("projects");
	const [open, setOpen] = useState(false);
	const profiles = teamProfiles(projectTeamMembers);

	const stack = profiles.length > 0 ? <AvatarStack max={5} profiles={profiles} size="lg" /> : null;
	if (!editable) {
		return stack;
	}

	return (
		<Popover onOpenChange={setOpen} open={open}>
			<PopoverTrigger asChild>
				{stack ? (
					<button
						aria-label={t("detail.members.listHeading")}
						className="cursor-pointer rounded-full transition-opacity hover:opacity-90"
						type="button"
					>
						{stack}
					</button>
				) : (
					<Button
						aria-label={t("detail.members.listHeading")}
						className={cn(
							"size-10 p-0 text-inherit opacity-0 transition-opacity hover:bg-current/10 hover:text-inherit focus-visible:opacity-100",
							open ? "opacity-100" : revealClassName,
						)}
						size="icon"
						title={t("detail.members.listHeading")}
						type="button"
						variant="ghost"
					>
						<Users className="size-5" />
					</Button>
				)}
			</PopoverTrigger>
			{/* Solid, not the floating glass; the sidebar's section inside. */}
			<PopoverContent align="end" className="w-96 bg-background p-4 backdrop-blur-none">
				<ProjectTeamMembersSection
					catalog={catalog}
					defaultExpanded
					projectId={projectId}
					projectTeamMembers={projectTeamMembers}
					variant="sidebar"
				/>
			</PopoverContent>
		</Popover>
	);
}
