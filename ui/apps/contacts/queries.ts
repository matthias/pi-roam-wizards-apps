import { keepPreviousData, queryOptions, useQuery } from "../../platform/query.ts";
import { getContact, getContacts } from "./api/contacts.ts";
import { type ContactsRoleMenuConfig, getContactsRoleMenuConfig } from "./api/role-menu-settings.ts";
import { type ContactSettings, getContactSettings } from "./api/settings.ts";
import { contactKeys } from "./query-keys.ts";
import type { ContactsQueryParams } from "./src/schema/types.ts";

// biome-ignore lint/performance/noBarrelFile: preserve the module's established query-hook import path
export {
	useCreateContactMutation,
	useDeleteContactMutation,
} from "./contact-list-optimistic.ts";
export {
	useAddContactRoleMutation,
	useRemoveContactRoleMutation,
	useUpdateContactMutation,
} from "./optimistic-mutations.ts";
export { contactKeys, contactsListQueryKeyParts } from "./query-keys.ts";

export function contactsListOptions(params: ContactsQueryParams) {
	return queryOptions({
		queryKey: contactKeys.list(params),
		queryFn: ({ signal }) => getContacts(params, signal),
		placeholderData: keepPreviousData,
	});
}

export function useContactsListQuery(params: ContactsQueryParams) {
	return useQuery(contactsListOptions(params));
}

export function contactDetailOptions(id: string) {
	return queryOptions({
		queryKey: contactKeys.detail(id),
		queryFn: ({ signal }) => getContact(id, signal),
	});
}

export function useContactDetailQuery(id: string | null) {
	return useQuery({
		...contactDetailOptions(id ?? ""),
		enabled: !!id,
	});
}

export function contactSettingsOptions() {
	return queryOptions({
		queryKey: contactKeys.settings(),
		queryFn: ({ signal }) => getContactSettings(signal),
	});
}

export function useContactSettingsQuery() {
	return useQuery(contactSettingsOptions());
}

export function contactsRoleMenuOptions() {
	return queryOptions({
		queryKey: contactKeys.roleMenu(),
		queryFn: ({ signal }) => getContactsRoleMenuConfig(signal),
	});
}

export function useContactsRoleMenuQuery() {
	return useQuery(contactsRoleMenuOptions());
}

export interface ContactSettingsPageData {
	roleMenuConfig: ContactsRoleMenuConfig;
	settings: ContactSettings;
}

export async function getContactSettingsPage(signal?: AbortSignal): Promise<ContactSettingsPageData> {
	const [settings, roleMenuConfig] = await Promise.all([
		getContactSettings(signal),
		getContactsRoleMenuConfig(signal),
	]);
	return { settings, roleMenuConfig };
}

export function contactSettingsPageOptions() {
	return queryOptions({
		queryKey: contactKeys.settingsPage(),
		queryFn: ({ signal }) => getContactSettingsPage(signal),
	});
}

export function useContactSettingsPageQuery() {
	return useQuery(contactSettingsPageOptions());
}
