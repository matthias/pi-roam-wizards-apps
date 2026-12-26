import {
	buildPlaceholderContext,
	resolvePlaceholders,
} from "../../../commercial-editor/commercial-core/placeholders.ts";
import { locale } from "../../../platform/i18n.ts";
import type { OrganizationProfileSettings } from "../../organization/api.ts";
import type { InvoiceListItem } from "../api.ts";

const shownDate = (date: string) => (date ? new Date(`${date}T00:00:00`).toLocaleDateString(locale()) : "");

/** An invoice's text with the names in braces filled in, in the language the pages show. */
export function resolvedInvoiceText(
	text: string | null | undefined,
	invoice: InvoiceListItem,
	company: OrganizationProfileSettings | null | undefined,
	fallbackNumber: string,
): string {
	if (!text) {
		return "";
	}
	const money = (value: number) =>
		new Intl.NumberFormat(locale(), { style: "currency", currency: invoice.currency || "EUR" }).format(value);
	const to = invoice.recipientSnapshot;
	return resolvePlaceholders(
		text,
		buildPlaceholderContext({
			recipient: {
				company_name: to?.displayName,
				email: to?.email,
				vat_id: to?.vatId,
				address_full: to
					? [to.address.street, `${to.address.postalCode} ${to.address.city}`.trim(), to.address.country]
							.filter(Boolean)
							.join(", ")
					: null,
			},
			invoice: {
				invoice_number: invoice.number || fallbackNumber,
				issue_date: shownDate(invoice.date),
				due_date: shownDate(invoice.dueDate),
			},
			totals: {
				subtotal_formatted: money(invoice.sumNetto),
				total_formatted: money(invoice.sumBrutto),
				taxAmount_formatted: money(invoice.tax),
				currency: invoice.currency,
			},
			sender: { company_name: company?.name || company?.brand_name },
		}),
	);
}
