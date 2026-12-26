import { toast } from "sonner";
import { beginOptimisticUpdate, useMutation, useQueryClient } from "../../platform/query.ts";
import { addContactRole, removeContactRole, updateContact } from "./api/contacts.ts";
import type { ContactsRoleMenuConfig } from "./api/role-menu-settings.ts";
import { setContactsRoleMenuConfig } from "./api/role-menu-settings.ts";
import type { ContactSettings } from "./api/settings.ts";
import { setContactSettings } from "./api/settings.ts";
import { contactKeys } from "./query-keys.ts";
import type { ContactListItem, ContactRole } from "./src/schema/types.ts";

export function patchContact(current: ContactListItem | undefined, patch: Parameters<typeof updateContact>[1]) {
	return current ? ({ ...current, ...patch } as ContactListItem) : current;
}

export function useUpdateContactMutation(id: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (patch: Parameters<typeof updateContact>[1]) => updateContact(id, patch),
		onMutate: async (patch) => ({
			transaction: await beginOptimisticUpdate<ContactListItem>(queryClient, {
				queryKey: contactKeys.detail(id),
				update: (current) => patchContact(current, patch),
			}),
		}),
		onError: (_error, _patch, context) => {
			context?.transaction.rollback();
			toast.error("Could not save the contact.");
		},
		onSuccess: (saved) => {
			queryClient.setQueryData(contactKeys.detail(id), saved);
		},
	});
}

export function useAddContactRoleMutation(id: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (role: ContactRole) => addContactRole(id, role),
		onMutate: async (role) => ({
			transaction: await beginOptimisticUpdate<ContactListItem>(queryClient, {
				queryKey: contactKeys.detail(id),
				update: (current) => (current ? { ...current, roles: [...new Set([...current.roles, role])] } : current),
			}),
		}),
		onError: (_error, _role, context) => {
			context?.transaction.rollback();
			toast.error("Could not add the contact role.");
		},
		onSuccess: (saved) => {
			queryClient.setQueryData(contactKeys.detail(id), saved);
		},
	});
}

export function useRemoveContactRoleMutation(id: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (role: ContactRole) => removeContactRole(id, role),
		onMutate: async (role) => ({
			transaction: await beginOptimisticUpdate<ContactListItem>(queryClient, {
				queryKey: contactKeys.detail(id),
				update: (current) =>
					current
						? {
								...current,
								roles: current.roles.filter((value) => value !== role),
							}
						: current,
			}),
		}),
		onError: (_error, _role, context) => {
			context?.transaction.rollback();
			toast.error("Could not remove the contact role.");
		},
		onSuccess: (saved) => {
			queryClient.setQueryData(contactKeys.detail(id), saved);
		},
	});
}
