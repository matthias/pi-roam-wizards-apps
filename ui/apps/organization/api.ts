// The organization's own record, as the pages read and write it.

import { isThere, ONLY, records, rowOf } from "../../platform/records.ts";

export type CompanyType = "sole_proprietorship" | "company" | "association" | "public";

export interface OrganizationProfileSettings {
	about?: string | null;
	address_city?: string | null;
	address_country?: string | null;
	address_street?: string | null;
	address_street_2?: string | null;
	address_zip?: string | null;
	bank_account_name?: string | null;
	bank_bic?: string | null;
	bank_iban?: string | null;
	bank_name?: string | null;
	brand_name?: string | null;
	company_registration_number?: string | null;
	company_type?: CompanyType | null;
	email?: string | null;
	imprint_url?: string | null;
	logo_url?: string | null;
	managing_director?: string | null;
	name?: string | null;
	owner?: string | null;
	phone?: string | null;
	tag_line?: string | null;
	tax_number?: string | null;
	vat_id?: string | null;
	website?: string | null;
}

/** The organization's own app calls its record by its name, the others by its app's too. */
const called = (entity: string) => (records().app === "organization" ? entity : `organization.${entity}`);

/** The organization; without its app, what the app shown says of the sender itself. */
export async function getOrganizationProfileSettings(signal?: AbortSignal): Promise<OrganizationProfileSettings> {
	if (isThere("organization")) return (await rowOf(called("profile"), ONLY, signal)) as OrganizationProfileSettings;
	const row = await rowOf("settings", ONLY, signal);
	const text = (name: string) => (row[`sender_${name}`] ? String(row[`sender_${name}`]) : null);
	return {
		name: text("name"),
		address_street: text("address"),
		email: text("email"),
		phone: text("phone"),
		vat_id: text("vat_id"),
		tax_number: text("tax_number"),
		company_registration_number: text("register"),
		bank_name: text("bank"),
		bank_iban: text("iban"),
		bank_bic: text("bic"),
	};
}

const LOGO_SIDE = 480;

/** Keeps a picture as the logo, no larger than a document needs it. */
export async function uploadOrganizationLogo(file: File): Promise<{ logo_url: string }> {
	const picture = await createImageBitmap(file);
	const scale = Math.min(1, LOGO_SIDE / Math.max(picture.width, picture.height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(picture.width * scale));
	canvas.height = Math.max(1, Math.round(picture.height * scale));
	canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
	const logo_url = canvas.toDataURL("image/png");
	await records().change([{ entity: "profile", id: ONLY, set: { logo_url } }]);
	return { logo_url };
}
