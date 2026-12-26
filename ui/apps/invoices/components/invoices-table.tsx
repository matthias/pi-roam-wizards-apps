import { FileEdit } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { showsRecord } from "../../../platform/point.ts";
import { TableRowActions } from "../../../ui-core/components/admin/list/table-row-actions.tsx";
import {
	STICKY_HEADER_CLASS,
	TableSelectionCell,
	TableSelectionHeader,
} from "../../../ui-core/components/admin/list/table-selection-cell.tsx";
import { TableSortableHeader } from "../../../ui-core/components/admin/list/table-sortable-header.tsx";
import { DropdownMenuItem } from "../../../ui-core/components/ui/dropdown-menu.tsx";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "../../../ui-core/components/ui/table.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { AnimatedDownloadIcon } from "../../../ui-icons/animated/icons/animated-download-icon.tsx";
import type { InvoiceListItem } from "../api.ts";
import { InvoiceStatusBadge } from "./invoice-status-badge.tsx";
import type { InvoicesColumnVisibility, InvoicesSortColumn } from "./invoices-display-dialog.tsx";

const COLUMN_TO_SORT: Partial<Record<keyof InvoicesColumnVisibility, InvoicesSortColumn>> = {
	number: "number",
	date: "date",
	dueDate: "dueDate",
	sumBrutto: "sumBrutto",
};

/** What a phone leaves out, so the total stays in view; the row says whom and by when below the number. */
const WIDE_ONLY: ReadonlySet<keyof InvoicesColumnVisibility> = new Set(["date", "dueDate", "recipient", "content"]);

type TableSize = "compact" | "normal";

interface InvoicesTableProps {
	columnOrder: (keyof InvoicesColumnVisibility)[];
	columnVisibility: InvoicesColumnVisibility;
	formatCurrency: (n: number) => string;
	invoices: InvoiceListItem[];
	onDownloadPdf: (invoice: InvoiceListItem) => void;
	onEdit?: (invoice: InvoiceListItem) => void;
	onRowClick: (invoice: InvoiceListItem) => void;
	onSelectAll: (checked: boolean | "indeterminate") => void;
	onSelectOne: (id: string, checked: boolean) => void;
	onSortChange: (column: InvoicesSortColumn) => void;
	selectedIds: Set<string>;
	sortBy: InvoicesSortColumn;
	sortOrder: "asc" | "desc";
	tableSize: TableSize;
}

export function InvoicesTable({
	invoices,
	columnVisibility,
	columnOrder,
	sortBy,
	sortOrder,
	tableSize,
	selectedIds,
	onSortChange,
	onSelectAll,
	onSelectOne,
	onRowClick,
	onDownloadPdf,
	onEdit,
	formatCurrency,
}: InvoicesTableProps) {
	const { t } = useTranslation("invoices");

	const allSelected = invoices.length > 0 && selectedIds.size === invoices.length;
	const someSelected = selectedIds.size > 0 && selectedIds.size < invoices.length;

	const labels: Record<keyof InvoicesColumnVisibility, string> = useMemo(
		() => ({
			number: t("number"),
			date: t("date"),
			dueDate: t("dueDate"),
			recipient: t("recipient"),
			sumBrutto: t("brutto"),
			content: t("content"),
		}),
		[t],
	);

	const compact = tableSize === "compact";
	const onPhone = (key: keyof InvoicesColumnVisibility) =>
		columnVisibility.number && WIDE_ONLY.has(key) ? "max-sm:hidden" : "";

	return (
		<Table noWrapper>
			<TableHeader className={STICKY_HEADER_CLASS}>
				<TableRow
					className={`group border-b-0 hover:bg-transparent ${compact ? "[&>th]:!py-1.5" : "[&>th]:!py-3"}`}
				>
					<TableSelectionHeader
						aria-label={t("selectAll", { defaultValue: "Select all" })}
						checked={someSelected && !allSelected ? "indeterminate" : allSelected}
						compact={compact}
						onCheckedChange={onSelectAll}
					/>
					{columnOrder.map((key) => {
						if (!columnVisibility[key]) {
							return null;
						}
						const sortColumn = COLUMN_TO_SORT[key];
						if (sortColumn) {
							return (
								<TableSortableHeader<InvoicesSortColumn>
									className={onPhone(key)}
									column={sortColumn}
									compact={compact}
									key={key}
									onSort={onSortChange}
									sortBy={sortBy}
									sortOrder={sortOrder}
								>
									{labels[key]}
								</TableSortableHeader>
							);
						}
						return (
							<TableHead className={cn(compact && "!py-1.5 h-8", onPhone(key))} key={key}>
								{labels[key]}
							</TableHead>
						);
					})}
					<TableHead className={`w-[40px] px-1 ${compact ? "!py-1.5 h-8" : ""}`} />
				</TableRow>
			</TableHeader>
			<TableBody>
				{invoices.map((inv) => (
					<TableRow
						className={`group cursor-pointer ${compact ? "[&>td]:!py-1.5" : "[&>td]:!py-3"}`}
						data-state={selectedIds.has(inv.id) ? "selected" : undefined}
						key={inv.id}
						{...showsRecord("invoice", inv.id)}
						onClick={() => onRowClick(inv)}
					>
						<TableSelectionCell
							checked={selectedIds.has(inv.id)}
							compact={compact}
							hoverReveal
							id={inv.id}
							onCheckedChange={onSelectOne}
						/>
						{columnOrder.map((key) => {
							if (!columnVisibility[key]) {
								return null;
							}
							const val =
								key === "number" ? (
									<>
										<span className="flex items-center gap-2">
											{inv.number}
											<InvoiceStatusBadge status={inv.status} />
										</span>
										<span className="mt-1 block whitespace-normal font-normal text-muted-foreground text-xs sm:hidden">
											{columnVisibility.recipient ? (
												<span className="block wrap-anywhere">{inv.recipientSnapshot?.displayName}</span>
											) : null}
											{columnVisibility.dueDate ? `${t("due")}: ${inv.dueDate}` : null}
										</span>
									</>
								) : key === "date" ? (
									inv.date
								) : key === "dueDate" ? (
									inv.dueDate
								) : key === "recipient" ? (
									(inv.recipientSnapshot?.displayName ?? "-")
								) : key === "sumBrutto" ? (
									formatCurrency(inv.sumBrutto)
								) : (
									inv.content
								);
							return (
								<TableCell className={cn(key === "number" && "font-medium", onPhone(key))} key={key}>
									{val}
								</TableCell>
							);
						})}
						<TableRowActions compact={compact}>
							<DropdownMenuItem
								onClick={(e) => {
									e.stopPropagation();
									onDownloadPdf(inv);
								}}
							>
								<AnimatedDownloadIcon className="mr-2" size="sm" />
								{t("downloadPdf")}
							</DropdownMenuItem>
							{onEdit ? (
								<DropdownMenuItem
									onClick={(e) => {
										e.stopPropagation();
										onEdit(inv);
									}}
								>
									<FileEdit className="mr-2 h-4 w-4" />
									{t("edit", { context: "invoice" })}
								</DropdownMenuItem>
							) : null}
						</TableRowActions>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}
