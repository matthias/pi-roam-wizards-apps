// Whom work is given to: the people of this place, and the persons Contacts knows, those of the role "team" first.

import { useQuery } from "../../platform/query.ts";
import { allOf, people as signedIn } from "../../platform/records.ts";

export interface TeamMemberCatalogRow {
	email: string | null;
	full_name: string;
	id: string;
	/** Signs in here, or has the role "team" in Contacts. */
	team: boolean;
}

export type AssigneeProfiles = Map<string, { full_name: string; id: string }>;

export function useTeamMembersCatalogQuery() {
	return useQuery({
		queryKey: ["contacts", "people"],
		queryFn: async ({ signal }): Promise<TeamMemberCatalogRow[]> => {
			const people = await allOf(
				{ entity: "contacts.contact", filter: [{ field: "type", is: "equal", value: "person" }] },
				signal,
			);
			return [
				...signedIn().map(({ id, name }) => ({ id, full_name: name, email: null, team: true })),
				...people.map((row) => ({
					id: row.id,
					full_name: String(row.display_name),
					email: row.email as string | null,
					team: String(row.roles ?? "")
						.split(",")
						.includes("team"),
				})),
			];
		},
	});
}

export const buildAssigneeProfileMap = (rows: readonly TeamMemberCatalogRow[]): AssigneeProfiles =>
	new Map(rows.map(({ id, full_name }) => [id, { id, full_name }]));

/** The team first, each group by name. */
export const memberOptions = (rows: readonly TeamMemberCatalogRow[]) =>
	[...rows]
		.sort((a, b) => Number(b.team) - Number(a.team) || a.full_name.localeCompare(b.full_name))
		.map(({ id, full_name, email }) => ({ label: full_name, value: id, ...(email ? { description: email } : {}) }));
