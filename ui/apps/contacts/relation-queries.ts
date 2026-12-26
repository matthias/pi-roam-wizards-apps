import { queryOptions, useMutation, useQuery, useQueryClient } from "../../platform/query.ts";
import {
	createContactRelation,
	deleteContactRelation,
	getContactRelations,
	updateContactRelation,
} from "./api/contacts.ts";
import { contactKeys } from "./query-keys.ts";
import type { ContactRelationCreateInput, ContactRelationUpdateInput } from "./src/schema/contact-relations.ts";
import type { ContactRelation } from "./src/schema/types.ts";

export function contactRelationsOptions(contactId: string, options?: { includeInactive?: boolean }) {
	return queryOptions({
		queryKey: contactKeys.relations(contactId, options?.includeInactive === true),
		queryFn: ({ signal }) => getContactRelations(contactId, options, signal),
	});
}

export function useContactRelationsQuery(contactId: string | null, options?: { includeInactive?: boolean }) {
	return useQuery({
		...contactRelationsOptions(contactId ?? "", options),
		enabled: !!contactId,
	});
}

async function invalidateRelationQueries(
	queryClient: ReturnType<typeof useQueryClient>,
	relation: Pick<ContactRelation, "from_contact_id" | "to_contact_id">,
) {
	await Promise.all([
		queryClient.invalidateQueries({
			queryKey: contactKeys.relations(relation.from_contact_id, false),
		}),
		queryClient.invalidateQueries({
			queryKey: contactKeys.relations(relation.to_contact_id, false),
		}),
		queryClient.invalidateQueries({
			queryKey: contactKeys.relations(relation.from_contact_id, true),
		}),
		queryClient.invalidateQueries({
			queryKey: contactKeys.relations(relation.to_contact_id, true),
		}),
		queryClient.invalidateQueries({
			queryKey: contactKeys.detail(relation.from_contact_id),
		}),
		queryClient.invalidateQueries({
			queryKey: contactKeys.detail(relation.to_contact_id),
		}),
	]);
}

export function useCreateContactRelationMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: ContactRelationCreateInput) => createContactRelation(input),
		onSuccess: async (relation) => {
			await invalidateRelationQueries(queryClient, relation);
		},
	});
}

export function useUpdateContactRelationMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: { patch: ContactRelationUpdateInput; relationId: string }) =>
			updateContactRelation(input.relationId, input.patch),
		onSuccess: async (relation) => {
			await invalidateRelationQueries(queryClient, relation);
		},
	});
}

export function useDeleteContactRelationMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (relationId: string) => deleteContactRelation(relationId),
		onSuccess: async (relation) => {
			await invalidateRelationQueries(queryClient, relation);
		},
	});
}
