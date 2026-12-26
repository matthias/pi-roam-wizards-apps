import { keepPreviousData, queryOptions, useQuery } from "../../platform/query.ts";
import { getCommercialSettings } from "../commercial-settings/api.ts";
import { getOrganizationProfileSettings } from "../organization/api.ts";
import type { OffersQueryParams } from "./api.ts";
import { getNextOfferNumber, getOffer, getOfferBlocks, getOfferSettings, getOffers, getOfferVersions } from "./api.ts";

// biome-ignore lint/performance/noBarrelFile: preserve the module's established query-hook import path
export {
	useCreateOfferMutation,
	useCreateOfferVersionMutation,
	useDeleteOfferMutation,
} from "./complex-optimistic-mutations.ts";
export { useUpdateOfferMutation } from "./optimistic-mutations.ts";

import { offerKeys } from "./query-keys.ts";

export { offerKeys } from "./query-keys.ts";

import { getContact } from "../contacts/api/contacts.ts";

export function offersListOptions(params: OffersQueryParams) {
	return queryOptions({
		queryKey: offerKeys.list(params),
		queryFn: ({ signal }) => getOffers(params, signal),
		placeholderData: keepPreviousData,
	});
}

export function useOffersListQuery(params: OffersQueryParams) {
	return useQuery(offersListOptions(params));
}

export function offerDetailOptions(id: string) {
	return queryOptions({
		queryKey: offerKeys.detail(id),
		queryFn: ({ signal }) => getOffer(id, signal),
	});
}

export function useOfferDetailQuery(id: string | null) {
	return useQuery({
		...offerDetailOptions(id ?? ""),
		enabled: !!id,
	});
}

export function offerSettingsPageOptions() {
	return queryOptions({
		queryKey: offerKeys.settingsPage(),
		queryFn: async ({ signal }) => {
			const [settings, commercialSettings] = await Promise.all([
				getOfferSettings(signal),
				getCommercialSettings(signal).catch(() => null),
			]);
			return {
				settings,
				commercialSettings: commercialSettings ?? null,
			};
		},
	});
}

export function useOfferSettingsPageQuery(enabled = true) {
	return useQuery({
		...offerSettingsPageOptions(),
		enabled,
	});
}

export function nextOfferNumberOptions() {
	return queryOptions({
		queryKey: offerKeys.nextNumber(),
		queryFn: async () => {
			const r = await getNextOfferNumber();
			return r.offer_number;
		},
	});
}

export function useNextOfferNumberQuery(enabled: boolean) {
	return useQuery({
		...nextOfferNumberOptions(),
		enabled,
	});
}

export function offerDetailPageOptions(id: string) {
	return queryOptions({
		queryKey: offerKeys.detailPage(id),
		queryFn: async ({ signal }) => {
			const [offer, blocks, profile] = await Promise.all([
				getOffer(id, signal),
				getOfferBlocks(id, signal),
				getOrganizationProfileSettings(signal).catch(() => null),
			]);
			return { offer, blocks, companyProfile: profile ?? null };
		},
	});
}

export function useOfferDetailPageQuery(id: string | null) {
	return useQuery({
		...offerDetailPageOptions(id ?? ""),
		enabled: !!id,
	});
}

/** The contact an offer is for. */
export function useOfferClientQuery(clientId: string | null | undefined) {
	return useQuery({
		queryKey: [...offerKeys.all, "client", clientId ?? ""],
		queryFn: ({ signal }) => getContact(clientId!, signal),
		enabled: Boolean(clientId),
	});
}

export function offerEditPageOptions(id: string) {
	return queryOptions({
		queryKey: offerKeys.editPage(id),
		queryFn: async ({ signal }) => {
			const [offer, blocks, profile, commercial] = await Promise.all([
				getOffer(id, signal),
				getOfferBlocks(id, signal),
				getOrganizationProfileSettings(signal).catch(() => null),
				getCommercialSettings(signal).catch(() => null),
			]);
			return {
				offer,
				blocks,
				companyProfile: profile ?? null,
				commercialSettings: commercial ?? null,
			};
		},
	});
}

export function useOfferEditPageQuery(id: string | null) {
	return useQuery({
		...offerEditPageOptions(id ?? ""),
		enabled: !!id,
	});
}

export function offerVersionsOptions(id: string) {
	return queryOptions({
		queryKey: offerKeys.versions(id),
		queryFn: ({ signal }) => getOfferVersions(id, signal),
	});
}

export function useOfferVersionsQuery(id: string | null) {
	return useQuery({
		...offerVersionsOptions(id ?? ""),
		enabled: !!id,
	});
}
