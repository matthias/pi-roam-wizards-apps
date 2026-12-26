import { queryOptions, useMutation, useQuery, useQueryClient } from "../../platform/query.ts";
import { getCommercialSettings } from "../commercial-settings/api.ts";
import { getContact } from "../contacts/api/contacts.ts";
import { getOrganizationProfileSettings } from "../organization/api.ts";
import type { InvoiceCreateInput } from "./api.ts";
import {
	cancelInvoice,
	createInvoice,
	deleteInvoice,
	getInvoice,
	getInvoiceBlocks,
	getInvoiceSettings,
	getInvoices,
	issueInvoice,
	markInvoice,
} from "./api.ts";
import { normalizeInvoiceTaxRates } from "./lib/invoice-tax-rates.ts";

export const invoiceKeys = {
	all: ["invoices"] as const,
	list: () => [...invoiceKeys.all, "list"] as const,
	detail: (id: string) => [...invoiceKeys.all, "detail", id] as const,
	blocks: (id: string) => [...invoiceKeys.all, "blocks", id] as const,
	editPage: (id: string) => [...invoiceKeys.all, "edit-page", id] as const,
	settings: () => [...invoiceKeys.all, "settings"] as const,
	taxRates: () => [...invoiceKeys.all, "tax-rates"] as const,
	modalContacts: () => [...invoiceKeys.all, "modal-contacts"] as const,
};

export const invoicesListOptions = queryOptions({
	queryKey: invoiceKeys.list(),
	queryFn: ({ signal }) => getInvoices(signal),
});

export function useInvoicesListQuery() {
	return useQuery(invoicesListOptions);
}

export function useInvoiceDetailQuery(id: string | null) {
	return useQuery({
		queryKey: invoiceKeys.detail(id ?? ""),
		queryFn: ({ signal }) => getInvoice(id ?? "", signal),
		enabled: Boolean(id),
	});
}

export const invoiceEditPageOptions = (id: string) =>
	queryOptions({
		queryKey: invoiceKeys.editPage(id),
		queryFn: async ({ signal }) => {
			const [invoice, blocks, company] = await Promise.all([
				getInvoice(id, signal),
				getInvoiceBlocks(id, signal),
				getOrganizationProfileSettings(signal),
			]);
			return { invoice, blocks, company };
		},
	});

export function useInvoiceEditPageQuery(id: string | null) {
	return useQuery({ ...invoiceEditPageOptions(id ?? ""), enabled: Boolean(id) });
}

export function useInvoiceBlocksQuery(id: string | null) {
	return useQuery({
		queryKey: invoiceKeys.blocks(id ?? ""),
		queryFn: ({ signal }) => getInvoiceBlocks(id ?? "", signal),
		enabled: Boolean(id),
	});
}

export function useInvoiceSettingsQuery(enabled = true) {
	return useQuery({
		queryKey: invoiceKeys.settings(),
		queryFn: ({ signal }) => getInvoiceSettings(signal),
		enabled,
	});
}

export function useInvoiceTaxRatesQuery(enabled = true) {
	return useQuery({
		queryKey: invoiceKeys.taxRates(),
		queryFn: async ({ signal }) => {
			const settings = await getCommercialSettings(signal).catch(() => null);
			return normalizeInvoiceTaxRates(settings?.tax_rates);
		},
		enabled,
	});
}

export function useCreateInvoiceMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: InvoiceCreateInput) => createInvoice(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
		},
	});
}

export function useDeleteInvoiceMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: string) => deleteInvoice(id),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: invoiceKeys.list() });
		},
	});
}

export function useIssueInvoiceMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: string) => issueInvoice(id),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
		},
	});
}

export function useMarkInvoiceMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ id, as }: { id: string; as: "sent" | "paid" }) => markInvoice(id, as),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
		},
	});
}

export function useCancelInvoiceMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: string) => cancelInvoice(id),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
		},
	});
}

/** The contact an invoice is for. */
export function useInvoiceClientQuery(clientId: string | null | undefined) {
	return useQuery({
		queryKey: [...invoiceKeys.all, "client", clientId ?? ""],
		queryFn: ({ signal }) => getContact(clientId!, signal),
		enabled: Boolean(clientId),
	});
}
