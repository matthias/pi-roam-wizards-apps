import { queryOptions, useMutation, useQuery, useQueryClient } from "../../platform/query.ts";
import { getOrganizationProfileSettings, uploadOrganizationLogo } from "./api.ts";

export const organizationProfileKeys = {
	all: ["organization-profile", "settings"] as const,
};

export const organizationProfileSettingsOptions = queryOptions({
	queryKey: organizationProfileKeys.all,
	queryFn: ({ signal }) => getOrganizationProfileSettings(signal),
});

export function useOrganizationProfileSettingsQuery() {
	return useQuery(organizationProfileSettingsOptions);
}

export function useUploadOrganizationLogoMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: uploadOrganizationLogo,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: organizationProfileKeys.all });
		},
	});
}
