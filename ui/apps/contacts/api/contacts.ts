// Contacts and how they belong together, as the pages read and write them.

import type { Plain, PlainRow } from "../../../../kit/define.ts";
import type { Query } from "../../../../kit/shapes.ts";
import { contactsApp } from "../../../../plugins/contacts/app.ts";
import { allOf, differing, records, rowOf, settable } from "../../../platform/records.ts";
import type { ContactRelationCreateInput, ContactRelationUpdateInput } from "../src/schema/contact-relations.ts";
import type {
	ContactListItem,
	ContactRelation,
	ContactRelationListItem,
	ContactRole,
	ContactsQueryParams,
} from "../src/schema/types.ts";
import type { ContactCreateInput, ContactUpdateInput } from "../src/schema/zod.ts";

export type {
	ContactCreateInput,
	ContactListItem,
	ContactRelation,
	ContactRelationCreateInput,
	ContactRelationListItem,
	ContactRelationUpdateInput,
	ContactRole,
	ContactsQueryParams,
	ContactUpdateInput,
} from "../src/schema/index.ts";

/** The contacts app calls a contact by its name, every other app by its app's too. */
const called = (entity: string) => (records().app === "contacts" ? entity : `contacts.${entity}`);

const list = (value: Plain | undefined) => (value ? String(value).split(",").filter(Boolean) : []);

export const contactOf = (row: PlainRow) =>
	({
		...row,
		contact_name: row.contact_name ?? "",
		created_by: null,
		last_imported_at: null,
		roles: list(row.roles),
	}) as unknown as ContactListItem;

/** What a page's contact is as a record: its own name kept only where it isn't what the record is called anyway. */
function valuesOf({ roles, ...patch }: Partial<ContactCreateInput>): Record<string, Plain> {
	const values = settable(contactsApp.entities.contact!, patch);
	if (patch.type === "organisation" && patch.display_name !== undefined)
		values.display_name_override = patch.display_name === patch.legal_name ? null : patch.display_name;
	return roles === undefined ? values : { ...values, roles: roles.join(",") };
}

const SORTED: Readonly<Record<string, string>> = { location: "address_city" };

export async function getContacts(params: ContactsQueryParams = {}, signal?: AbortSignal) {
	const page = params.page ?? 1;
	const pageSize = params.pageSize ?? 25;
	const filter: Query["filter"] = [];
	if (params.type) filter.push({ field: "type", is: "equal", value: params.type });
	if (params.role) filter.push({ field: "roles", is: "has", value: params.role });
	const sortBy = params.sortBy ?? "display_name";
	const found = await records().find(
		{
			entity: called("contact"),
			filter,
			sort: { field: SORTED[sortBy] ?? sortBy, down: params.sortOrder === "desc" },
			limit: pageSize,
			offset: (page - 1) * pageSize,
			...(params.search?.trim() ? { search: params.search.trim() } : {}),
		},
		signal,
	);
	return { data: (found.rows as PlainRow[]).map(contactOf), page, pageSize, total: found.total };
}

export const getContact = async (id: string, signal?: AbortSignal) =>
	contactOf(await rowOf(called("contact"), id, signal));

export async function createContact(input: ContactCreateInput) {
	const { ids } = await records().change([{ entity: "contact", set: valuesOf(input) }]);
	return getContact(ids[0]!);
}

export async function updateContact(id: string, patch: Partial<ContactCreateInput>) {
	const set = differing(await rowOf("contact", id), valuesOf(patch));
	if (Object.keys(set).length > 0) await records().change([{ entity: "contact", id, set }]);
	return getContact(id);
}

export async function deleteContact(id: string) {
	await records().change([{ entity: "contact", id, remove: true }]);
	return { ok: true as const, id };
}

export async function addContactRole(id: string, role: ContactRole) {
	const { roles } = await getContact(id);
	return updateContact(id, { roles: [...new Set([...roles, role])] });
}

export async function removeContactRole(id: string, role: ContactRole) {
	const { roles } = await getContact(id);
	return updateContact(id, { roles: roles.filter((one) => one !== role) });
}

export async function getContactRelations(
	id: string,
	options?: { includeInactive?: boolean },
	signal?: AbortSignal,
): Promise<ContactRelationListItem[]> {
	const sides = await Promise.all(
		(["from_contact_id", "to_contact_id"] as const).map((field) =>
			allOf({ entity: called("relation"), filter: [{ field, is: "equal", value: id }] }, signal),
		),
	);
	const today = new Date().toISOString().slice(0, 10);
	const rows = sides
		.flat()
		.filter(({ valid_to }) => options?.includeInactive || !valid_to || String(valid_to) >= today);
	return Promise.all(
		rows.map(async (row) => {
			const other = row.from_contact_id === id ? row.to_contact_id : row.from_contact_id;
			return {
				...row,
				other_contact: await getContact(String(other), signal),
			} as unknown as ContactRelationListItem;
		}),
	);
}

const relation = async (id: string) => (await rowOf("relation", id)) as unknown as ContactRelation;

export async function createContactRelation(input: ContactRelationCreateInput) {
	const set = settable(contactsApp.entities.relation!, input);
	return relation((await records().change([{ entity: "relation", set }])).ids[0]!);
}

export async function updateContactRelation(id: string, patch: ContactRelationUpdateInput) {
	await records().change([{ entity: "relation", id, set: settable(contactsApp.entities.relation!, patch) }]);
	return relation(id);
}

export async function deleteContactRelation(id: string) {
	const gone = await relation(id);
	await records().change([{ entity: "relation", id, remove: true }]);
	return gone;
}
