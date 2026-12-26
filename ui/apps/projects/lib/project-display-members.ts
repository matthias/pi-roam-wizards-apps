import type { Profile } from "../../../ui-core/components/layout/shell/avatar-stack.tsx";
import type { ProjectTeamMemberRow } from "../api.ts";

/** The team's faces, the lead first. */
export const teamProfiles = (team: readonly ProjectTeamMemberRow[]): Profile[] =>
	[...team]
		.sort((a, b) => Number(b.role === "project-lead") - Number(a.role === "project-lead"))
		.map(({ user_id, full_name }) => ({ id: user_id, full_name, is_connected: true }));
