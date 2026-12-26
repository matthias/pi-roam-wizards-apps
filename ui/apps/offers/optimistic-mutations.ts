import { toast } from "sonner";
import { beginOptimisticUpdate, useMutation, useQueryClient } from "../../platform/query.ts";
import type { OfferListItem, OfferUpdateInput } from "./api.ts";
import { updateOffer } from "./api.ts";
import { offerKeys } from "./query-keys.ts";

interface OfferPageData {
	offer: OfferListItem;
	[key: string]: unknown;
}

export function patchOffer(current: OfferListItem | undefined, patch: OfferUpdateInput) {
	return current ? { ...current, ...patch } : current;
}

export function patchOfferPage(current: OfferPageData | undefined, patch: OfferUpdateInput): OfferPageData | undefined {
	return current ? { ...current, offer: { ...current.offer, ...patch } } : current;
}

export function useUpdateOfferMutation(id: string | null) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (patch: OfferUpdateInput) => updateOffer(id!, patch),
		onMutate: async (patch) => {
			if (!id) {
				return { transactions: [] };
			}
			return {
				transactions: await Promise.all([
					beginOptimisticUpdate<OfferListItem>(queryClient, {
						queryKey: offerKeys.detail(id),
						update: (current) => patchOffer(current, patch),
					}),
					beginOptimisticUpdate<OfferPageData>(queryClient, {
						queryKey: offerKeys.detailPage(id),
						update: (current) => patchOfferPage(current, patch),
					}),
					beginOptimisticUpdate<OfferPageData>(queryClient, {
						queryKey: offerKeys.editPage(id),
						update: (current) => patchOfferPage(current, patch),
					}),
				]),
			};
		},
		onError: (_error, _patch, context) => {
			context?.transactions.forEach((transaction) => transaction.rollback());
			toast.error("Could not save the offer.");
		},
		onSuccess: (saved) => {
			if (!id) {
				return;
			}
			queryClient.setQueryData(offerKeys.detail(id), saved);
			for (const queryKey of [offerKeys.detailPage(id), offerKeys.editPage(id)]) {
				queryClient.setQueryData<OfferPageData>(queryKey, (current) =>
					current ? { ...current, offer: saved } : current,
				);
			}
		},
	});
}
