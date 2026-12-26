import { nextReferenceId } from "../../../../plugins/contacts/app.ts";
import { allOf, ONLY, records, rowOf } from "../../../platform/records.ts";

export interface ContactSettings {
	default_language: string;
	id_offset: number;
	id_postfix: string;
	id_prefix: string;
	languages: string[];
	salutations: string[];
}

const list = (value: unknown) =>
	String(value ?? "")
		.split(",")
		.filter(Boolean);

export async function getContactSettings(signal?: AbortSignal): Promise<ContactSettings> {
	const row = await rowOf("settings", ONLY, signal);
	return {
		default_language: String(row.default_language ?? ""),
		id_offset: Number(row.id_offset ?? 1),
		id_postfix: String(row.id_postfix ?? ""),
		id_prefix: String(row.id_prefix ?? ""),
		languages: list(row.languages),
		salutations: list(row.salutations),
	};
}

export async function getNextReferenceId(signal?: AbortSignal) {
	const [settings, contacts] = await Promise.all([
		rowOf("settings", ONLY, signal),
		allOf({ entity: "contact", filter: [{ field: "reference_id", is: "set" }] }, signal),
	]);
	return nextReferenceId(
		settings,
		contacts.map((contact) => String(contact.reference_id)),
		String(new Date().getFullYear()),
	);
}

export async function setContactSettings({ languages, salutations, ...input }: ContactSettings) {
	const set = { ...input, languages: languages.join(","), salutations: salutations.join(",") };
	await records().change([{ entity: "settings", id: ONLY, set }]);
	return getContactSettings();
}
