import { useTranslation } from "../../../platform/i18n.ts";
import { showsRecord } from "../../../platform/point.ts";
import { adminListCardsGridClassName } from "../../../ui-core/components/admin/list/admin-list-cards-grid.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { cn } from "../../../ui-core/utils.ts";
import type { InvoiceListItem } from "../api.ts";

import { InvoiceStatusBadge } from "./invoice-status-badge.tsx";

type TableSize = "compact" | "normal";

interface InvoicesCardsProps {
	formatCurrency: (n: number) => string;
	invoices: InvoiceListItem[];
	onCardClick: (invoice: InvoiceListItem) => void;
	onDownloadPdf: (invoice: InvoiceListItem) => void;
	onEdit?: (invoice: InvoiceListItem) => void;
	tableSize: TableSize;
}

export function InvoicesCards({
	invoices,
	tableSize,
	onCardClick,
	onDownloadPdf,
	onEdit,
	formatCurrency,
}: InvoicesCardsProps) {
	const { t } = useTranslation("invoices");

	return (
		<div className={adminListCardsGridClassName(tableSize)}>
			{invoices.map((invoice) => (
				<div
					className={cn("ui-card-raised ui-card-interactive text-left", tableSize === "compact" ? "p-3" : "p-4")}
					key={invoice.id}
					{...showsRecord("invoice", invoice.id)}
				>
					<div
						className="cursor-pointer"
						onClick={() => onCardClick(invoice)}
						onKeyDown={(e) => e.key === "Enter" && onCardClick(invoice)}
						role="button"
						tabIndex={0}
					>
						<p className="flex items-center gap-2 font-medium">
							{invoice.number}
							<InvoiceStatusBadge status={invoice.status} />
						</p>
						<p className={`text-muted-foreground text-sm ${tableSize === "compact" ? "mt-1" : "mt-2"}`}>
							{invoice.content}
						</p>
						{invoice.recipientSnapshot && (
							<p className={`text-muted-foreground text-sm ${tableSize === "compact" ? "mt-0.5" : "mt-1"}`}>
								{t("recipient")}: {invoice.recipientSnapshot.displayName}
							</p>
						)}
						<p className={`font-medium text-sm ${tableSize === "compact" ? "mt-0.5" : "mt-2"}`}>
							{formatCurrency(invoice.sumBrutto)}
						</p>
						<p className={`text-muted-foreground text-xs ${tableSize === "compact" ? "mt-0.5" : "mt-1"}`}>
							{t("date")}: {invoice.date} · {t("due")}: {invoice.dueDate}
						</p>
					</div>
					<div className={`flex gap-2 ${tableSize === "compact" ? "mt-2" : "mt-3"}`}>
						<Button
							onClick={(e) => {
								e.stopPropagation();
								onDownloadPdf(invoice);
							}}
							size="sm"
							type="button"
							variant="outline"
						>
							{t("downloadPdf")}
						</Button>
						{onEdit ? (
							<Button
								onClick={(e) => {
									e.stopPropagation();
									onEdit(invoice);
								}}
								size="sm"
								type="button"
								variant="outline"
							>
								{t("edit", { context: "invoice" })}
							</Button>
						) : null}
					</div>
				</div>
			))}
		</div>
	);
}
