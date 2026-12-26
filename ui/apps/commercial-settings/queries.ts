import { toast } from "sonner";
import { beginOptimisticUpdate, queryOptions, useMutation, useQuery, useQueryClient } from "../../platform/query.ts";
import type { CommercialSettings } from "./api.ts";
import { getCommercialSettings, getDisciplines, setCommercialSettings } from "./api.ts";

export const commercialSettingsKeys = {
	all: ["commercial-settings"] as const,
};

export const commercialSettingsOptions = queryOptions({
	queryKey: commercialSettingsKeys.all,
	queryFn: ({ signal }) => getCommercialSettings(signal),
});

export function useCommercialSettingsQuery() {
	return useQuery(commercialSettingsOptions);
}

/** Fails where the organization app is not installed: the pages then leave disciplines out. */
export function useDisciplinesQuery() {
	return useQuery({
		queryKey: [...commercialSettingsKeys.all, "disciplines"],
		queryFn: ({ signal }) => getDisciplines(signal),
		retry: false,
	});
}

export function useSetCommercialSettingsMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: setCommercialSettings,
		onMutate: async (input) => {
			const transaction = await beginOptimisticUpdate<CommercialSettings>(queryClient, {
				queryKey: commercialSettingsKeys.all,
				update: (current) => ({ ...current, ...input }),
			});
			return { transaction };
		},
		onError: (_error, _input, context) => {
			context?.transaction.rollback();
			toast.error("Could not save commercial settings.");
		},
		onSuccess: (saved) => {
			queryClient.setQueryData(commercialSettingsKeys.all, saved);
		},
	});
}
