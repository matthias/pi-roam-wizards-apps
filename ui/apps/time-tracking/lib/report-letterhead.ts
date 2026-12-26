/** Contact fields used to fill the optional report recipient block. */
export interface ReportRecipientContact {
	address_city?: string | null;
	address_country?: string | null;
	address_info?: string | null;
	address_street?: string | null;
	address_zip?: string | null;
	contact_name?: string | null;
	display_name?: string | null;
	email?: string | null;
	id: string;
	vat_id?: string | null;
}

export interface ReportSenderProfile {
	address_city?: string | null;
	address_country?: string | null;
	address_street?: string | null;
	address_zip?: string | null;
	brand_name?: string | null;
	logo_url?: string | null;
	name?: string | null;
}

export function formatPartyAddress(parts: {
	city?: string | null;
	country?: string | null;
	extra?: string | null;
	street?: string | null;
	zip?: string | null;
}): string | null {
	const lines: string[] = [];
	const street = [parts.street, parts.extra]
		.map((part) => part?.trim())
		.filter(Boolean)
		.join("\n");
	if (street) {
		lines.push(street);
	}
	const location = [parts.zip, parts.city, parts.country]
		.map((part) => part?.trim())
		.filter(Boolean)
		.join(", ");
	if (location) {
		lines.push(location);
	}
	return lines.length > 0 ? lines.join("\n") : null;
}

export function formatSenderAddress(profile: ReportSenderProfile): string | null {
	return formatPartyAddress({
		city: profile.address_city,
		country: profile.address_country,
		street: profile.address_street,
		zip: profile.address_zip,
	});
}

export function formatRecipientAddress(contact: ReportRecipientContact): string | null {
	return formatPartyAddress({
		city: contact.address_city,
		country: contact.address_country,
		extra: contact.address_info,
		street: contact.address_street,
		zip: contact.address_zip,
	});
}

export function senderDisplayName(profile: ReportSenderProfile | null): string | null {
	return profile?.name?.trim() || profile?.brand_name?.trim() || null;
}
