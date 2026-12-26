import type { InvoiceListItem } from "../api.ts";

export type InvoicesListFilter = "overdue" | null;

/** Today's date as an ISO `YYYY-MM-DD` string (local time), for date comparisons. */
export function todayIsoDate(): string {
	const now = new Date();
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, "0");
	const d = String(now.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

export function parseInvoicesListFilter(value: string | null): InvoicesListFilter {
	return value === "overdue" ? "overdue" : null;
}

/** Whether the money for an invoice should be there by now. */
export const isOverdue = ({ status, dueDate, sumBrutto }: InvoiceListItem, today = todayIsoDate()): boolean =>
	(status === "issued" || status === "sent") && sumBrutto > 0 && dueDate < today;

/** Applies a status filter to the in-memory invoice list. */
export function applyInvoicesListFilter(
	invoices: InvoiceListItem[],
	filter: InvoicesListFilter,
	today = todayIsoDate(),
): InvoiceListItem[] {
	if (filter === "overdue") {
		return invoices.filter((inv) => isOverdue(inv, today));
	}
	return invoices;
}
