import { Check, Download, FileText, MoreVertical, Settings, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CommercialBlockTotals } from "../../../commercial-editor/commercial-core/components/CommercialBlockTotals.tsx";
import { DocumentFinalNotesBlock } from "../../../commercial-editor/commercial-core/components/DocumentFinalNotesBlock.tsx";
import { DocumentIntroductionBlock } from "../../../commercial-editor/commercial-core/components/DocumentIntroductionBlock.tsx";
import type { CommercialBlock } from "../../../commercial-editor/commercial-core/types/blocks.ts";
import { BlockEditor } from "../../../commercial-editor/components/block-editor.tsx";
import { type DocumentDraft, mergeDocument } from "../../../commercial-editor/merge-document.ts";
import { stripHtmlTags } from "../../../commercial-editor/types.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { PdfPreviewSheet, usePageConfig } from "../../../platform/index.tsx";
import { useLiveDraft } from "../../../platform/live-draft.ts";
import { showsRecord, useShownRecord } from "../../../platform/point.ts";
import { useQueryClient } from "../../../platform/query.ts";
import { isThere } from "../../../platform/records.ts";
import { useNavigate, useParams } from "../../../platform/router.tsx";
import {
	DOC_SIDEBAR_WIDTH_TRANSITION_CLASS,
	DocSidebarLayout,
	DocSidebarToggle,
} from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar.tsx";
import { useDocSidebar } from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar-store.ts";
import {
	TopbarActionLabel,
	topbarIconButtonClassName,
} from "../../../ui-core/components/layout/shell/topbar-action-label.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Card, CardContent } from "../../../ui-core/components/ui/card.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "../../../ui-core/components/ui/dropdown-menu.tsx";
import { Skeleton } from "../../../ui-core/components/ui/skeleton.tsx";
import { cn } from "../../../ui-core/utils.ts";
import {
	downloadInvoicePdf,
	fetchInvoicePdf,
	type InvoiceBlock,
	type InvoiceBlockType,
	type InvoiceDraft,
	type InvoiceListItem,
	saveInvoiceDraft,
} from "../api.ts";
import { InvoiceConfirm } from "../components/invoice-confirm.tsx";
import { InvoiceDocumentHeader } from "../components/invoice-document-header.tsx";
import { InvoiceSettingsPanel } from "../components/invoice-settings-panel.tsx";
import { InvoiceStatusBadge } from "../components/invoice-status-badge.tsx";
import { useInvoicesModuleSecondaryShellNav } from "../hooks/use-invoices-module-secondary-shell-nav.tsx";
import { resolvedInvoiceText } from "../lib/invoice-placeholders.ts";
import { useScrollCollapse } from "../lib/use-scroll-collapse.ts";
import {
	invoiceEditPageOptions,
	useDeleteInvoiceMutation,
	useInvoiceClientQuery,
	useInvoiceEditPageQuery,
	useInvoiceTaxRatesQuery,
	useIssueInvoiceMutation,
} from "../queries.ts";

const INVOICE_DRAFT_DOC_SIDEBAR_KEY = "invoices.draft";

function toCommercialBlocks(
	blocks:
		| {
				id: string;
				type: string;
				content_json: Record<string, unknown>;
				order_index: number;
		  }[]
		| null
		| undefined,
): CommercialBlock[] {
	return (blocks ?? []).map((block) => ({
		id: block.id,
		type: block.type,
		content: block.content_json,
		order_index: block.order_index,
	}));
}

const NO_BLOCKS: CommercialBlock[] = [];

/** Hours without a price: their discipline has no rate, or they have no discipline. */
const isUnpricedTime = ({ type, content }: CommercialBlock) =>
	type === "line_item" && content.unit === "h" && Number(content.cost_per_item ?? 0) === 0;

const draftOf = (page: { invoice: InvoiceListItem; blocks: InvoiceBlock[] }): DocumentDraft<InvoiceListItem> => ({
	head: page.invoice,
	blocks: toCommercialBlocks(page.blocks),
});

const savedAs = ({ head, blocks }: DocumentDraft<InvoiceListItem>): InvoiceDraft => ({
	invoice: head,
	blocks: blocks.map((block, order_index) => ({
		id: block.id,
		type: block.type as InvoiceBlockType,
		content_json: (block.content as Record<string, unknown>) ?? {},
		order_index,
	})),
});

const said = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * The invoice draft editor, as a page or embedded in a host pane.
 *
 * `embedded` matches `InvoiceDetailPage`'s: ids as props, no module secondary
 * nav, no `InvoiceDocumentHeader`, and no status redirect — the host chose this
 * editor from the record's phase and owns the URL.
 */
export function InvoiceEditPage(props?: { embedded?: boolean; invoiceId?: string }) {
	const embedded = props?.embedded ?? false;
	const { t } = useTranslation("invoices");
	const navigate = useNavigate();
	const routeParams = useParams<{ id: string }>();
	const id = props?.invoiceId ?? routeParams.id;

	const { data: pageData, isLoading } = useInvoiceEditPageQuery(id ?? null);
	const issueMutation = useIssueInvoiceMutation();
	const deleteMutation = useDeleteInvoiceMutation();

	const taxRatesQuery = useInvoiceTaxRatesQuery();
	const taxRates = useMemo(() => taxRatesQuery.data ?? [], [taxRatesQuery.data]);

	const queryClient = useQueryClient();
	const server = useMemo(() => (pageData ? draftOf(pageData) : undefined), [pageData]);
	const { draft, change, flush, saving } = useLiveDraft<DocumentDraft<InvoiceListItem>>({
		id,
		server,
		merge: mergeDocument,
		save: (from, to) => saveInvoiceDraft(savedAs(from), savedAs(to)),
		read: async () => {
			const options = invoiceEditPageOptions(id ?? "");
			await queryClient.cancelQueries({ queryKey: options.queryKey });
			return draftOf(await queryClient.fetchQuery({ ...options, staleTime: 0 }));
		},
	});
	const invoice = draft?.head ?? null;
	const { data: client } = useInvoiceClientQuery(invoice?.clientId);
	const blocks = draft?.blocks ?? NO_BLOCKS;
	const setBlocks = useCallback((next: CommercialBlock[]) => change((now) => ({ ...now, blocks: next })), [change]);
	const patchInvoice = useCallback(
		(patch: Partial<InvoiceListItem>) => change((now) => ({ ...now, head: { ...now.head, ...patch } })),
		[change],
	);
	const [editingIntro, setEditingIntro] = useState(false);
	const [editingFinalNotes, setEditingFinalNotes] = useState(false);
	const [downloadingPdf, setDownloadingPdf] = useState(false);
	const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
	const settingsSidebar = useDocSidebar(INVOICE_DRAFT_DOC_SIDEBAR_KEY);
	const settingsSidebarOpen = settingsSidebar.open;
	// Only widen the content column when the sidebar occupies an inline column.
	const settingsInlineOpen = settingsSidebar.mode === "inline" && settingsSidebarOpen;
	const contentMaxWidthClass = settingsInlineOpen ? "max-w-7xl" : "max-w-6xl";
	const { collapsed: headerCollapsed, onScroll, scrollRef } = useScrollCollapse();
	const [issueConfirmOpen, setIssueConfirmOpen] = useState(false);

	// Only drafts are editable (immutability boundary). Embedded, the host
	// already picked this view from the phase and owns the URL, so a status
	// change must not navigate the reader out of the pane.
	useEffect(() => {
		if (!embedded && invoice && invoice.status !== "draft") {
			navigate(`/mdl/invoices/${invoice.id}`, { replace: true });
		}
	}, [embedded, invoice, navigate]);

	const { moduleRootCrumb } = useInvoicesModuleSecondaryShellNav();

	const handleIssue = useCallback(async () => {
		if (!invoice) {
			return;
		}
		try {
			await flush();
			await issueMutation.mutateAsync(invoice.id);
			// Embedded, the phase switch alone shows the issued invoice in place.
			if (!embedded) {
				navigate(`/mdl/invoices/${invoice.id}`);
			}
		} catch (error) {
			toast.error(said(error));
		}
	}, [embedded, invoice, flush, issueMutation, navigate]);

	const handleDeleteConfirmed = useCallback(async () => {
		if (!invoice) {
			return;
		}
		try {
			await deleteMutation.mutateAsync(invoice.id);
			navigate("/mdl/invoices");
		} catch (error) {
			toast.error(said(error));
		}
	}, [invoice, deleteMutation, navigate]);

	const handleDownloadPdf = useCallback(async () => {
		if (!invoice) {
			return;
		}
		setDownloadingPdf(true);
		try {
			await flush();
			await downloadInvoicePdf(invoice.id);
		} catch (error) {
			toast.error(said(error));
		} finally {
			setDownloadingPdf(false);
		}
	}, [flush, invoice]);

	// Draft-phase PDF preview (legacy engency parity): persist what's on
	// screen, render server-side, show in the in-app sheet.
	const [previewOpen, setPreviewOpen] = useState(false);
	const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
	const [previewLoading, setPreviewLoading] = useState(false);
	const handlePreviewPdf = useCallback(async () => {
		if (!invoice) {
			return;
		}
		setPreviewLoading(true);
		try {
			await flush();
			const { blob } = await fetchInvoicePdf(invoice.id);
			setPreviewBlob(blob);
			setPreviewOpen(true);
		} catch (error) {
			toast.error(said(error));
		} finally {
			setPreviewLoading(false);
		}
	}, [flush, invoice]);

	const actions = useMemo(
		() => (
			<div className="flex items-center gap-2">
				<Button
					className={topbarIconButtonClassName}
					disabled={issueMutation.isPending}
					onClick={() => setIssueConfirmOpen(true)}
					size="sm"
					variant="outline"
				>
					<Check className="mr-1.5 h-4 w-4" />
					<TopbarActionLabel>{t("issueAction", { defaultValue: "Issue invoice" })}</TopbarActionLabel>
				</Button>
			</div>
		),
		[downloadingPdf, handleDownloadPdf, handlePreviewPdf, issueMutation.isPending, previewLoading, saving, t],
	);

	const more = (
		<>
			<DropdownMenuItem disabled={previewLoading} onClick={handlePreviewPdf}>
				<FileText className="mr-2 h-4 w-4" />
				{t("previewPdf", { defaultValue: "Preview PDF" })}
			</DropdownMenuItem>
			<DropdownMenuItem disabled={downloadingPdf} onClick={handleDownloadPdf}>
				<Download className="mr-2 h-4 w-4" />
				{t("downloadPdf")}
			</DropdownMenuItem>
			<DropdownMenuSeparator />
			<DropdownMenuItem
				className="text-destructive focus:text-destructive"
				onClick={() => setDeleteConfirmOpen(true)}
			>
				<Trash2 className="mr-2 h-4 w-4" />
				{t("delete", { defaultValue: "Delete" })}
			</DropdownMenuItem>
		</>
	);

	const breadcrumbs = useMemo(
		() => [
			...(moduleRootCrumb ? [moduleRootCrumb] : []),
			{ label: invoice?.title || invoice?.number || t("draft", { defaultValue: "Draft" }) },
		],
		[moduleRootCrumb, invoice?.title, invoice?.number, t],
	);

	usePageConfig({
		actions,
		more,
		status: saving ? <span className="text-muted-foreground text-xs">{t("saving")}</span> : null,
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
				<Skeleton className="h-32 w-full" />
				<Skeleton className="h-48 w-full" />
			</section>
		);
	}
	if (!invoice) {
		return (
			<p className="p-page text-muted-foreground text-sm">{t("notFound", { defaultValue: "Invoice not found." })}</p>
		);
	}

	const currency = invoice.currency || "EUR";
	const defaultTaxRate = invoice.defaultTaxRate ?? 20;
	const clientName =
		(invoice.clientId ? client?.display_name : undefined) ?? (invoice.recipientSnapshot?.displayName || undefined);

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-hidden" {...showsRecord("invoice", invoice.id)}>
			{embedded ? null : (
				<InvoiceDocumentHeader
					clientId={invoice.clientId}
					clientName={clientName}
					collapsed={headerCollapsed}
					compactStatus={<InvoiceStatusBadge status={invoice.status} />}
					{...(isThere("contacts")
						? { onChangeClient: (clientId: string | null) => patchInvoice({ clientId }) }
						: {})}
					onTitleChange={(title) => patchInvoice({ title })}
					status={invoice.status}
					title={invoice.title ?? ""}
					titlePlaceholder={t("invoiceTitle", {
						defaultValue: "Invoice title",
					})}
				/>
			)}

			<div className="flex min-h-0 flex-1 flex-col">
				<div className="flex h-11 shrink-0 items-center">
					<div
						className={cn(
							"flex w-full items-center justify-end px-page",
							DOC_SIDEBAR_WIDTH_TRANSITION_CLASS,
							contentMaxWidthClass,
						)}
					>
						<DocSidebarToggle
							label={t("toggleInvoiceSettings")}
							storageKey={INVOICE_DRAFT_DOC_SIDEBAR_KEY}
							text={t("settingsAction")}
						/>
					</div>
				</div>
				<div className="min-h-0 flex-1 overflow-y-auto" onScroll={onScroll} ref={scrollRef}>
					<DocSidebarLayout
						className={cn("p-page", contentMaxWidthClass)}
						inlineMinWidth={1200}
						resizable
						sidebar={
							<InvoiceSettingsPanel
								clientName={client?.display_name}
								invoice={invoice}
								onChange={patchInvoice}
								onDelete={() => setDeleteConfirmOpen(true)}
								settingsTaxRates={taxRates}
							/>
						}
						sidebarLabel={t("settingsPanelTitle")}
						storageKey={INVOICE_DRAFT_DOC_SIDEBAR_KEY}
					>
						<section className="w-full space-y-4">
							<Card className="w-full" variant="paper">
								<CardContent className="space-y-5 p-6">
									<DocumentIntroductionBlock
										content={invoice.introduction ?? ""}
										documentType="invoice"
										isEditing={editingIntro}
										onChange={(content: string) =>
											patchInvoice({ introduction: stripHtmlTags(content).trim() === "" ? "" : content })
										}
										onEditingChange={setEditingIntro}
										resolvedContent={resolvedInvoiceText(
											invoice.introduction,
											invoice,
											pageData?.company,
											t("draft"),
										)}
									/>

									{invoice.status === "draft" && blocks.some(isUnpricedTime) ? (
										<p className="rounded-md bg-amber-50 p-3 text-amber-700 text-sm dark:bg-amber-950/40 dark:text-amber-300">
											{t("unpricedTime")}
										</p>
									) : null}

									<BlockEditor
										blocks={blocks}
										currency={currency}
										documentStatus={invoice.status}
										documentType="invoice"
										offerSettings={{
											show_phase_index: invoice.showPhaseIndex,
											phase_index_pattern: invoice.phaseIndexPattern,
											show_tax_per_item: invoice.showTaxPerItem,
											default_tax_rate: defaultTaxRate,
											show_phase_totals: invoice.showPhaseTotals,
										}}
										onChange={setBlocks}
										taxRates={taxRates}
									/>

									<CommercialBlockTotals
										blocks={blocks as never}
										currency={currency}
										defaultTaxRate={defaultTaxRate}
										documentType="invoice"
										hideWhenNoItems={false}
										phaseIndexPattern={invoice.phaseIndexPattern ?? "1."}
										showPhaseIndex={invoice.showPhaseIndex ?? true}
										showPhaseTotals={(invoice.phasesEnabled ?? false) && (invoice.showPhaseTotals ?? false)}
										showTaxPerItem={invoice.showTaxPerItem ?? true}
									/>

									<DocumentFinalNotesBlock
										content={invoice.finalNotes ?? ""}
										documentType="invoice"
										isEditing={editingFinalNotes}
										onChange={(content: string) =>
											patchInvoice({ finalNotes: stripHtmlTags(content).trim() === "" ? "" : content })
										}
										onEditingChange={setEditingFinalNotes}
										resolvedContent={resolvedInvoiceText(
											invoice.finalNotes,
											invoice,
											pageData?.company,
											t("draft"),
										)}
										showBorder={false}
									/>
								</CardContent>
							</Card>
						</section>
					</DocSidebarLayout>
				</div>
			</div>

			<PdfPreviewSheet
				blob={previewBlob}
				downloadLabel={t("downloadPdf", { defaultValue: "Download PDF" })}
				fileName={`${invoice.number || t("draft")}.pdf`}
				onOpenChange={setPreviewOpen}
				open={previewOpen}
				title={invoice.number || t("previewPdf", { defaultValue: "Preview PDF" })}
			/>

			<InvoiceConfirm
				action={t("issueAction")}
				description={t("issueConfirmDescription")}
				onConfirm={handleIssue}
				onOpenChange={setIssueConfirmOpen}
				open={issueConfirmOpen}
				title={t("issueConfirm")}
			/>
			<InvoiceConfirm
				action={t("delete")}
				description={t("deleteInvoiceConfirmDescription")}
				destructive
				onConfirm={handleDeleteConfirmed}
				onOpenChange={setDeleteConfirmOpen}
				open={deleteConfirmOpen}
				title={t("deleteInvoiceConfirm")}
			/>
		</div>
	);
}
