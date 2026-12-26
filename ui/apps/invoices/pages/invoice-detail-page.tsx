import { Ban, Download, Send, Wallet } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { CommercialBlockTotals } from "../../../commercial-editor/commercial-core/components/CommercialBlockTotals.tsx";
import type { CommercialBlock } from "../../../commercial-editor/commercial-core/types/blocks.ts";
import { BlockEditor } from "../../../commercial-editor/components/block-editor.tsx";
import { sanitizeHtml } from "../../../commercial-editor/types.ts";
import { isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { showsRecord, useShownRecord } from "../../../platform/point.ts";
import { useNavigate, useParams } from "../../../platform/router.tsx";
import {
	TopbarActionLabel,
	topbarIconButtonClassName,
} from "../../../ui-core/components/layout/shell/topbar-action-label.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Card, CardContent } from "../../../ui-core/components/ui/card.tsx";
import { DropdownMenuItem } from "../../../ui-core/components/ui/dropdown-menu.tsx";
import { Skeleton } from "../../../ui-core/components/ui/skeleton.tsx";
import { downloadInvoicePdf } from "../api.ts";
import { InvoiceConfirm } from "../components/invoice-confirm.tsx";
import { InvoiceDocumentHeader } from "../components/invoice-document-header.tsx";
import { InvoiceStatusBadge } from "../components/invoice-status-badge.tsx";
import { useInvoicesModuleSecondaryShellNav } from "../hooks/use-invoices-module-secondary-shell-nav.tsx";
import { resolvedInvoiceText } from "../lib/invoice-placeholders.ts";
import { useScrollCollapse } from "../lib/use-scroll-collapse.ts";
import { useCancelInvoiceMutation, useInvoiceEditPageQuery, useMarkInvoiceMutation } from "../queries.ts";
import { InvoiceEditPage } from "./invoice-edit-page.tsx";

function toCommercialBlocks(
	blocks: {
		id: string;
		type: string;
		content_json: Record<string, unknown>;
		order_index: number;
	}[],
): CommercialBlock[] {
	return blocks.map((block) => ({
		id: block.id,
		type: block.type,
		content: block.content_json,
		order_index: block.order_index,
	}));
}

/**
 * The invoice, as a page or embedded in a host pane.
 *
 * `embedded` matches the contacts/offers treatment: the id arrives as a prop,
 * the module's secondary nav stays out of the host's column, and the
 * `InvoiceDocumentHeader` gives way to the host's frame.
 *
 * **The phase picks the view**, as it does for offers: a draft renders the
 * DRAFT EDITOR — the same component the route's Edit action leads to — and
 * every later phase renders this read-only document, which is what an issued
 * invoice legally is.
 */
export function InvoiceDetailPage(props?: { embedded?: boolean; invoiceId?: string }) {
	const embedded = props?.embedded ?? false;
	const { t } = useTranslation("invoices");
	const navigate = useNavigate();
	const routeParams = useParams<{ id: string }>();
	const id = props?.invoiceId ?? routeParams.id;

	const { data: pageData, isLoading } = useInvoiceEditPageQuery(id ?? null);
	const markMutation = useMarkInvoiceMutation();
	const cancelMutation = useCancelInvoiceMutation();
	const [cancelOpen, setCancelOpen] = useState(false);
	const [downloadError, setDownloadError] = useState<string | null>(null);
	const { collapsed: headerCollapsed, onScroll, scrollRef } = useScrollCollapse();

	const invoice = pageData?.invoice ?? null;
	const blocks = useMemo(() => toCommercialBlocks(pageData?.blocks ?? []), [pageData?.blocks]);

	const { moduleRootCrumb } = useInvoicesModuleSecondaryShellNav();

	const handleDownload = useCallback(async () => {
		if (!invoice) {
			return;
		}
		try {
			await downloadInvoicePdf(invoice.id);
		} catch (err) {
			setDownloadError(err instanceof Error ? err.message : t("loadFailed"));
		}
	}, [invoice, t]);

	const status = invoice?.status ?? "draft";

	const actions = useMemo(() => {
		if (!invoice) {
			return null;
		}
		const busy = markMutation.isPending || cancelMutation.isPending;
		return (
			<div className="flex items-center gap-2">
				{status === "issued" && isEditable("invoices") ? (
					<Button
						className={topbarIconButtonClassName}
						disabled={busy}
						onClick={() => markMutation.mutate({ id: invoice.id, as: "sent" })}
						size="sm"
						variant="outline"
					>
						<Send className="mr-1.5 h-4 w-4" />
						<TopbarActionLabel>{t("markSent", { defaultValue: "Mark sent" })}</TopbarActionLabel>
					</Button>
				) : null}
				{(status === "issued" || status === "sent") && isEditable("invoices") ? (
					<Button
						className={topbarIconButtonClassName}
						disabled={busy}
						onClick={() => markMutation.mutate({ id: invoice.id, as: "paid" })}
						size="sm"
						variant="outline"
					>
						<Wallet className="mr-1.5 h-4 w-4" />
						<TopbarActionLabel>{t("markPaid", { defaultValue: "Mark paid" })}</TopbarActionLabel>
					</Button>
				) : null}
				<Button className={topbarIconButtonClassName} onClick={handleDownload} size="sm" variant="outline">
					<Download className="mr-1.5 h-4 w-4" />
					<TopbarActionLabel>{t("downloadPdf")}</TopbarActionLabel>
				</Button>
			</div>
		);
	}, [invoice, status, markMutation, cancelMutation, handleDownload, navigate, t]);

	const breadcrumbs = useMemo(
		() => [...(moduleRootCrumb ? [moduleRootCrumb] : []), { label: invoice?.title || invoice?.number || t("draft") }],
		[moduleRootCrumb, invoice?.title, invoice?.number, t],
	);

	usePageConfig({
		actions,
		more:
			invoice && isEditable("invoices") && status !== "draft" && status !== "cancelled" && invoice.sumBrutto >= 0 ? (
				<DropdownMenuItem disabled={cancelMutation.isPending} onClick={() => setCancelOpen(true)}>
					<Ban className="mr-2 h-4 w-4" />
					{t("cancelInvoice", { defaultValue: "Storno" })}
				</DropdownMenuItem>
			) : null,
		breadcrumbs,
		contentStackBackground: "paper",
		// Embedded: the host owns the secondary column, and there is no
		// InvoiceDocumentHeader for a transparent topbar to blend into or float over.
		...(embedded ? {} : {}),
	});
	useShownRecord("invoice", invoice?.id);

	if (isLoading) {
		return (
			<section className="wizards-late w-full max-w-5xl space-y-4 p-page">
				<Skeleton className="h-8 w-64" />
				<Skeleton className="h-48 w-full" />
			</section>
		);
	}
	if (!invoice) {
		return (
			<p className="p-page text-muted-foreground text-sm">{t("notFound", { defaultValue: "Invoice not found." })}</p>
		);
	}

	if (invoice.status === "draft" && isEditable("invoices")) {
		return <InvoiceEditPage embedded={embedded} invoiceId={invoice.id} />;
	}

	const currency = invoice.currency || "EUR";

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-hidden" {...showsRecord("invoice", invoice.id)}>
			{embedded ? null : (
				<InvoiceDocumentHeader
					clientId={invoice.clientId}
					clientName={invoice.recipientSnapshot?.displayName}
					collapsed={headerCollapsed}
					compactStatus={<InvoiceStatusBadge status={status} />}
					isReadOnly
					onTitleChange={() => undefined}
					status={status}
					title={invoice.title || invoice.number}
				/>
			)}

			<div className="min-h-0 flex-1 overflow-y-auto" onScroll={onScroll} ref={scrollRef}>
				<section className="w-full max-w-5xl space-y-4 p-page">
					<Card className="w-full" variant="paper">
						<CardContent className="space-y-5 p-6">
							<p className="text-muted-foreground text-sm">
								{invoice.number || t("draft")} · {invoice.date} · {t("due")}: {invoice.dueDate}
							</p>

							{invoice.introduction ? (
								<div
									className="prose dark:prose-invert max-w-none text-sm [&_*:last-child]:mb-0"
									// biome-ignore lint/security/noDangerouslySetInnerHtml: rich-text rendered through the shared sanitizer
									dangerouslySetInnerHTML={{
										__html: sanitizeHtml(
											resolvedInvoiceText(invoice.introduction, invoice, pageData?.company, invoice.number),
										),
									}}
								/>
							) : null}

							<BlockEditor
								blocks={blocks}
								currency={currency}
								documentStatus={status}
								documentType="invoice"
								isReadOnly
								offerSettings={{
									show_phase_index: invoice.showPhaseIndex,
									phase_index_pattern: invoice.phaseIndexPattern,
									show_tax_per_item: invoice.showTaxPerItem,
									default_tax_rate: invoice.defaultTaxRate ?? 20,
									show_phase_totals: invoice.showPhaseTotals,
								}}
								onChange={() => undefined}
							/>

							<CommercialBlockTotals
								blocks={blocks as never}
								currency={currency}
								defaultTaxRate={invoice.defaultTaxRate ?? 20}
								documentType="invoice"
								hideWhenNoItems={false}
								phaseIndexPattern={invoice.phaseIndexPattern ?? "1."}
								showPhaseIndex={invoice.showPhaseIndex ?? true}
								showPhaseTotals={(invoice.phasesEnabled ?? false) && (invoice.showPhaseTotals ?? false)}
								showTaxPerItem={invoice.showTaxPerItem ?? true}
							/>

							{invoice.finalNotes ? (
								<div
									className="prose dark:prose-invert max-w-none text-muted-foreground text-sm [&_*:last-child]:mb-0"
									// biome-ignore lint/security/noDangerouslySetInnerHtml: rich-text rendered through the shared sanitizer
									dangerouslySetInnerHTML={{
										__html: sanitizeHtml(
											resolvedInvoiceText(invoice.finalNotes, invoice, pageData?.company, invoice.number),
										),
									}}
								/>
							) : null}

							{downloadError ? <p className="text-red-700 text-sm dark:text-red-300">{downloadError}</p> : null}
						</CardContent>
					</Card>
				</section>
			</div>
			<InvoiceConfirm
				action={t("cancelInvoice")}
				description={t("cancelInvoiceConfirmDescription")}
				onConfirm={async () => {
					try {
						const made = await cancelMutation.mutateAsync(invoice.id);
						navigate(`/mdl/invoices/${made.id}`);
					} catch (error) {
						toast.error(error instanceof Error ? error.message : String(error));
					}
				}}
				onOpenChange={setCancelOpen}
				open={cancelOpen}
				title={t("cancelInvoiceConfirm", { number: invoice.number })}
			/>
		</div>
	);
}
