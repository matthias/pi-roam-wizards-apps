import { MoreVertical, Settings, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { calculateTotals } from "../../../commercial-editor/calculations.ts";
import { CommercialBlockTotals } from "../../../commercial-editor/commercial-core/components/CommercialBlockTotals.tsx";
import { DocumentFinalNotesBlock } from "../../../commercial-editor/commercial-core/components/DocumentFinalNotesBlock.tsx";
import { DocumentIntroductionBlock } from "../../../commercial-editor/commercial-core/components/DocumentIntroductionBlock.tsx";
import { DocumentTitleBlock } from "../../../commercial-editor/commercial-core/components/DocumentTitleBlock.tsx";
import {
	buildPlaceholderContext,
	resolvePlaceholders,
} from "../../../commercial-editor/commercial-core/placeholders.ts";
import type { CommercialBlock } from "../../../commercial-editor/commercial-core/types/blocks.ts";
import { BlockEditor } from "../../../commercial-editor/components/block-editor.tsx";
import { type DocumentDraft, mergeDocument } from "../../../commercial-editor/merge-document.ts";
import { stripHtmlTags } from "../../../commercial-editor/types.ts";
import { Editable, isEditable } from "../../../platform/editable.tsx";
import { locale, useTranslation } from "../../../platform/i18n.ts";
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
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "../../../ui-core/components/ui/alert-dialog.tsx";
import { Button, buttonVariants } from "../../../ui-core/components/ui/button.tsx";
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
import { resolveBuiltInUnits } from "../../commercial-settings/lib/locale-config.ts";
import { normalizeCommercialUnits } from "../../commercial-settings/lib/normalize-commercial-units.ts";
import { getContact } from "../../contacts/api/contacts.ts";
import { ClientLine } from "../../contacts/components/client-line.tsx";
import type { OfferBlock, OfferBlockType, OfferListItem } from "../api.ts";
import { downloadOfferPdf, type OfferDraft, saveOfferDraft } from "../api.ts";
import { useDeleteOfferMutation } from "../complex-optimistic-mutations.ts";
import { DocumentHeader } from "../components/document-header.tsx";
import { DocumentTitle } from "../components/document-title.tsx";
import { OfferDraftToolbar } from "../components/offer-draft-toolbar.tsx";
import { OfferMetadataInline } from "../components/offer-metadata-inline.tsx";
import { OfferRecipientBlock } from "../components/offer-recipient-block.tsx";
import { OfferSenderBlock } from "../components/offer-sender-block.tsx";
import { OfferSettingsPanel } from "../components/offer-settings-panel.tsx";
import { OfferStatusBadge } from "../components/offer-status-badge.tsx";
import { OfferStatusStepper } from "../components/offer-status-stepper.tsx";
import { useOffersModuleSecondaryShellNav } from "../hooks/use-offers-module-secondary-shell-nav.tsx";
import { normalizeCommercialTaxRates, resolveDefaultTaxRateFromCommercial } from "../lib/commercial-tax-rates.ts";
import { formatContactSnapshot, formatEntityRecipientSnapshot } from "../lib/contact-snapshot.ts";
import { formatCurrency } from "../lib/offer-format.ts";
import { saveOfferPdf } from "../lib/offer-pdf.ts";
import { useScrollCollapse } from "../lib/use-scroll-collapse.ts";
import { offerEditPageOptions, useOfferClientQuery, useOfferEditPageQuery } from "../queries.ts";

const OFFER_DRAFT_DOC_SIDEBAR_KEY = "offers.draft";

// The former offers_apply_draft_patch / offers_apply_blocks_patch frontend
// tools were removed deliberately: agents edit offers through the backend
// operations (offers_update / offers_replace_blocks — approval-gated with
// durable grants), and this editor follows those writes live via the offers
// realtime binding. Frontend staging tools only worked with the edit page
// open, were invisible to the agent's reads, and duplicated the write path.

function toCommercialBlocks(blocks: OfferBlock[]): CommercialBlock[] {
	return blocks.map((block) => ({
		id: block.id,
		type: block.type,
		content: block.content_json,
		order_index: block.order_index,
	}));
}

interface OfferContactListItem {
	address_city: string | null;
	address_country: string | null;
	address_info: string | null;
	address_street: string | null;
	address_zip: string | null;
	contact_name: string;
	display_name: string;
	email: string | null;
	id: string;
	vat_id: string | null;
}

function formatDate(value: string | null | undefined): string {
	if (!value) {
		return "";
	}
	return new Date(value).toLocaleDateString(locale());
}

function buildTaxBreakdown(blocks: CommercialBlock[]): Array<{
	amount: number;
	rate: number;
}> {
	const taxMap = new Map<number, number>();
	for (const block of blocks) {
		if (block.type !== "line_item") {
			continue;
		}
		const content = (block.content as Record<string, unknown> | null | undefined) ?? {};
		const amount = Number(content.amount ?? 0);
		const costPerItem = Number(content.cost_per_item ?? 0);
		const subtotal = amount * costPerItem;
		const taxRate = Number(content.tax ?? 0);
		const taxAmount = subtotal * (taxRate / 100);
		if (taxAmount > 0) {
			taxMap.set(taxRate, (taxMap.get(taxRate) ?? 0) + taxAmount);
		}
	}
	return Array.from(taxMap.entries())
		.map(([rate, amount]) => ({ rate, amount }))
		.sort((a, b) => b.rate - a.rate);
}

/**
 * The offer draft editor, as a page or embedded in a host pane.
 *
 * `embedded` matches `OfferDetailPage`'s: ids as props, no module secondary
 * nav, no `DocumentHeader`, and no status redirect — the host owns the URL, so
 * navigating would eject the reader from the pane. The editing itself, the
 * external-change banner and the save path are unchanged; this IS the draft
 * editor, not a read-only rendering of one.
 */
const NO_BLOCKS: CommercialBlock[] = [];

const draftOf = (page: { offer: OfferListItem; blocks: OfferBlock[] }): DocumentDraft<OfferListItem> => ({
	head: page.offer,
	blocks: toCommercialBlocks(page.blocks),
});

const savedAs = ({ head, blocks }: DocumentDraft<OfferListItem>): OfferDraft => ({
	offer: head,
	blocks: blocks.map((block, order_index) => ({
		id: block.id,
		type: block.type as OfferBlockType,
		content_json: block.content as Record<string, unknown>,
		order_index,
	})),
});

export function OfferEditPage(props?: { embedded?: boolean; offerId?: string }) {
	const embedded = props?.embedded ?? false;
	const { t } = useTranslation("offers");
	const { t: tCommercial, i18n } = useTranslation("commercial-settings");
	const navigate = useNavigate();
	const routeParams = useParams<{ id: string }>();
	const id = props?.offerId ?? routeParams.id;

	const { data: pageData, isLoading: loading } = useOfferEditPageQuery(id ?? null);

	const deleteMutation = useDeleteOfferMutation({});

	const queryClient = useQueryClient();
	const server = useMemo(() => (pageData ? draftOf(pageData) : undefined), [pageData]);
	const { draft, change, flush, saving } = useLiveDraft<DocumentDraft<OfferListItem>>({
		id,
		server,
		merge: mergeDocument,
		save: (from, to) => saveOfferDraft(savedAs(from), savedAs(to)),
		read: async () => {
			const options = offerEditPageOptions(id ?? "");
			await queryClient.cancelQueries({ queryKey: options.queryKey });
			return draftOf(await queryClient.fetchQuery({ ...options, staleTime: 0 }));
		},
	});
	const offer = draft?.head ?? null;
	const { data: client } = useOfferClientQuery(offer?.client_id);
	const blocks = draft?.blocks ?? NO_BLOCKS;
	const companyProfile = pageData?.companyProfile ?? null;
	const commercialSettings = pageData?.commercialSettings ?? null;
	const setBlocks = useCallback((next: CommercialBlock[]) => change((now) => ({ ...now, blocks: next })), [change]);
	const patchOfferFields = useCallback(
		(patch: Partial<OfferListItem>) => change((now) => ({ ...now, head: { ...now.head, ...patch } })),
		[change],
	);
	const [downloadingPdf, setDownloadingPdf] = useState(false);
	const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
	const settingsSidebar = useDocSidebar(OFFER_DRAFT_DOC_SIDEBAR_KEY);
	const settingsSidebarOpen = settingsSidebar.open;
	// Cap the document+sidebar row: wider when the sidebar occupies an inline
	// column, reading width when closed/overlay.
	const settingsInlineOpen = settingsSidebar.mode === "inline" && settingsSidebarOpen;
	const contentMaxWidthClass = settingsInlineOpen ? "max-w-8xl" : "max-w-6xl";
	const { collapsed: headerCollapsed, onScroll, scrollRef } = useScrollCollapse();
	const [editingIntro, setEditingIntro] = useState(false);
	const [editingFinalNotes, setEditingFinalNotes] = useState(false);

	const normalizedEditorTaxRates = useMemo(
		() => normalizeCommercialTaxRates(commercialSettings?.tax_rates),
		[commercialSettings?.tax_rates],
	);
	const tenantFallbackTaxRate = useMemo(
		() => resolveDefaultTaxRateFromCommercial(normalizedEditorTaxRates),
		[normalizedEditorTaxRates],
	);

	useEffect(() => {
		if (!offer) {
			return;
		}
		// Embedded, the host chose this editor from the record's phase and owns the
		// URL; navigating on a status change would eject the reader from the pane.
		if (!embedded && offer.status !== "draft") {
			navigate(`/mdl/offers/${offer.id}`, { replace: true });
		}
	}, [embedded, offer, navigate]);

	const { moduleRootCrumb } = useOffersModuleSecondaryShellNav();

	const breadcrumbs = useMemo(
		() => [...(moduleRootCrumb ? [moduleRootCrumb] : []), { label: offer?.title || t("draft") }],
		[moduleRootCrumb, offer?.title, t],
	);

	const handleMarkAsReady = useCallback(async () => {
		if (!offer) {
			return;
		}
		try {
			patchOfferFields({ status: "ready" });
			await flush();
			// Embedded, the phase switch alone shows the ready state in place.
			if (embedded) {
				return;
			}
			navigate(`/mdl/offers/${offer.id}`);
		} catch (error) {
			toast.error(String(error));
		}
	}, [embedded, flush, navigate, offer, patchOfferFields]);

	// Draft-phase PDF preview (legacy engency parity): persist what's on
	// screen, render server-side, show in the in-app sheet.
	const [previewOpen, setPreviewOpen] = useState(false);
	const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
	const [previewLoading, setPreviewLoading] = useState(false);
	const handlePreviewPdf = useCallback(async () => {
		if (!offer) {
			return;
		}
		setPreviewLoading(true);
		try {
			await flush();
			setPreviewBlob(await downloadOfferPdf(offer.id));
			setPreviewOpen(true);
		} catch (error) {
			toast.error(String(error));
		} finally {
			setPreviewLoading(false);
		}
	}, [flush, offer]);

	const handleDownloadPdf = useCallback(async () => {
		if (!offer) {
			return;
		}
		setDownloadingPdf(true);
		try {
			await saveOfferPdf(offer.id, `${offer.offer_number ?? "offer"}.pdf`);
		} catch (error) {
			toast.error(String(error));
		} finally {
			setDownloadingPdf(false);
		}
	}, [offer]);

	const handleDeleteConfirmed = useCallback(async () => {
		if (!offer) {
			return;
		}
		await deleteMutation.mutateAsync(offer.id);
		navigate("/mdl/offers");
	}, [deleteMutation, navigate, offer]);

	const more = useMemo(
		() => (
			<DropdownMenuItem
				className="text-destructive focus:text-destructive"
				onClick={() => setDeleteConfirmOpen(true)}
			>
				<Trash2 className="mr-2 h-4 w-4" />
				{t("delete")}
			</DropdownMenuItem>
		),
		[t],
	);

	usePageConfig({
		...(isEditable("offers") ? { more } : {}),
		status: saving ? <span className="text-muted-foreground text-xs">{t("saving")}</span> : null,
		breadcrumbs,
		contentStackBackground: "paper",
		// Embedded: the host owns the secondary column, and there is no
		// DocumentHeader for a transparent topbar to blend into or float over.
		...(embedded ? {} : {}),
	});

	useShownRecord("offer", offer?.id);

	const totals = useMemo(
		() => calculateTotals(blocks, offer?.default_tax_rate ?? tenantFallbackTaxRate),
		[blocks, offer?.default_tax_rate, tenantFallbackTaxRate],
	);
	const taxBreakdown = useMemo(() => buildTaxBreakdown(blocks), [blocks]);
	const placeholderContext = useMemo(() => {
		if (!offer) {
			return null;
		}
		const recipientAddress = [offer.recipient_address].filter(Boolean).join(", ");
		return buildPlaceholderContext({
			recipient: {
				company_name: offer.recipient_name ?? "",
				contact_name: client?.contact_name ?? null,
				email: offer.recipient_email ?? null,
				address_full: recipientAddress || null,
				vat_id: client?.vat_id ?? null,
			},
			offer: {
				title: offer.title ?? "",
				offer_number: offer.offer_number ?? "",
				reference: offer.reference ?? null,
				created_at: formatDate(offer.created_at),
				valid_until: formatDate(offer.valid_until),
			},
			totals: {
				subtotal: totals.net,
				subtotal_formatted: formatCurrency(totals.net, offer.currency),
				total: totals.gross,
				total_formatted: formatCurrency(totals.gross, offer.currency),
				taxAmount_formatted: formatCurrency(totals.tax, offer.currency),
				currency: offer.currency,
			},
			sender: {
				company_name: companyProfile?.name ?? companyProfile?.brand_name ?? "",
				address_full:
					[
						companyProfile?.address_street,
						[companyProfile?.address_zip, companyProfile?.address_city, companyProfile?.address_country]
							.filter(Boolean)
							.join(", "),
					]
						.filter(Boolean)
						.join(", ") || null,
				email: companyProfile?.email ?? null,
				phone: companyProfile?.phone ?? null,
				vat_id: companyProfile?.vat_id ?? null,
			},
		});
	}, [client, companyProfile, offer, totals.gross, totals.net, totals.tax]);
	const resolvedIntro = useMemo(() => {
		if (!(offer?.introduction && placeholderContext)) {
			return "";
		}
		return resolvePlaceholders(offer.introduction, placeholderContext);
	}, [offer?.introduction, placeholderContext]);
	const resolvedFinalNotes = useMemo(() => {
		if (!(offer?.final_notes && placeholderContext)) {
			return "";
		}
		return resolvePlaceholders(offer.final_notes, placeholderContext);
	}, [offer?.final_notes, placeholderContext]);

	const handleClientSelect = useCallback(async (clientId: string) => {
		const contact = await getContact(clientId);
		return formatContactSnapshot(contact);
	}, []);

	const handleClientChange = useCallback(
		async (clientId: string | null) => {
			if (clientId) {
				const snapshot = await handleClientSelect(clientId);
				if (snapshot) {
					patchOfferFields({
						client_id: clientId,
						recipient_name: snapshot.recipient_name,
						recipient_address: snapshot.recipient_address,
						recipient_email: snapshot.recipient_email,
					});
					return;
				}
			}
			patchOfferFields({ client_id: clientId });
		},
		[handleClientSelect, patchOfferFields],
	);

	const handleRefreshClientSnapshot = useCallback(async () => {
		if (!offer?.client_id) {
			return;
		}
		const snapshot = await handleClientSelect(offer.client_id);
		if (!snapshot) {
			return;
		}
		patchOfferFields({
			recipient_name: snapshot.recipient_name,
			recipient_address: snapshot.recipient_address,
			recipient_email: snapshot.recipient_email,
		});
	}, [handleClientSelect, offer?.client_id, patchOfferFields]);

	// Backfill an empty recipient snapshot from the linked contact so the
	// editor (and PDF) match what the settings panel already shows live.
	const recipientHydrateRef = useRef<string | null>(null);
	useEffect(() => {
		recipientHydrateRef.current = null;
	}, [id]);
	useEffect(() => {
		if (!(offer?.client_id && offer.id)) {
			return;
		}
		if (offer.recipient_name?.trim()) {
			return;
		}
		if (recipientHydrateRef.current === offer.id) {
			return;
		}
		const entity = client;
		if (!entity?.display_name?.trim()) {
			return;
		}
		const snapshot = formatEntityRecipientSnapshot(entity);
		if (!snapshot.recipient_name) {
			return;
		}
		recipientHydrateRef.current = offer.id;
		patchOfferFields({
			recipient_name: snapshot.recipient_name,
			recipient_address: offer.recipient_address?.trim()
				? offer.recipient_address
				: snapshot.recipient_address || null,
			recipient_email: offer.recipient_email?.trim() ? offer.recipient_email : snapshot.recipient_email || null,
		});
	}, [client, offer, patchOfferFields]);

	const editorUnits = useMemo(
		() => normalizeCommercialUnits(commercialSettings?.units, resolveBuiltInUnits(tCommercial)),
		[commercialSettings?.units, i18n.language, tCommercial],
	);

	const linkedContact = useMemo(() => {
		if (!offer?.client_id) {
			return null;
		}
		const entity = client;
		if (!entity) {
			return null;
		}
		const snapshot = formatEntityRecipientSnapshot(entity);
		return {
			name: snapshot.recipient_name || null,
			address: snapshot.recipient_address || null,
			email: snapshot.recipient_email || null,
		};
	}, [client, offer?.client_id]);

	if (loading) {
		return (
			<div className="wizards-late flex min-h-0 flex-1 flex-col overflow-hidden">
				{embedded ? null : (
					<DocumentHeader>
						<Skeleton className="h-4 w-32" />
						<Skeleton className="h-8 w-64" />
						<div className="flex gap-2">
							<Skeleton className="h-8 w-20" />
							<Skeleton className="h-8 w-20" />
							<Skeleton className="h-8 w-24" />
						</div>
					</DocumentHeader>
				)}
				<div className="min-h-0 flex-1 overflow-y-auto">
					<section className="w-full max-w-6xl space-y-4 p-page">
						<Card variant="paper">
							<CardContent className="space-y-5 p-6">
								<div className="space-y-2">
									<Skeleton className="h-4 w-24" />
									<Skeleton className="h-10 w-full" />
								</div>
								<div className="space-y-2">
									<Skeleton className="h-4 w-32" />
									<Skeleton className="h-24 w-full" />
								</div>
								<div className="space-y-2">
									<Skeleton className="h-4 w-20" />
									<Skeleton className="h-32 w-full" />
								</div>
							</CardContent>
						</Card>
					</section>
				</div>
			</div>
		);
	}
	if (!offer) {
		return <p className="p-page text-muted-foreground text-sm">{t("notFound")}</p>;
	}

	const clientName = client?.display_name ?? offer.recipient_name;
	const clientContactName = offer.client_id ? client?.contact_name : null;
	const isReadOnly = offer.status === "accepted" || !isEditable("offers");
	const changeClient =
		!isReadOnly && offer.status === "draft" && isThere("contacts")
			? (id: string | null) =>
					void handleClientChange(id).catch((error: unknown) =>
						toast.error(error instanceof Error ? error.message : String(error)),
					)
			: undefined;

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-hidden" {...showsRecord("offer", offer.id)}>
			{embedded ? null : (
				<DocumentHeader collapsed={headerCollapsed} compactStatus={<OfferStatusBadge status={offer.status} />}>
					<ClientLine
						className="text-muted-foreground text-xs sm:text-sm"
						clientId={offer.client_id}
						name={clientName}
						none={t("noClientSelected")}
						onChange={changeClient}
					/>
					<DocumentTitle
						isReadOnly={isReadOnly}
						onBlur={() => void flush().catch((error) => toast.error(String(error)))}
						onChange={(title) => patchOfferFields({ title })}
						placeholder={t("offerTitle")}
						value={offer.title}
					/>
					<OfferStatusStepper status={offer.status} />
				</DocumentHeader>
			)}

			<OfferDraftToolbar
				contentClassName={cn(DOC_SIDEBAR_WIDTH_TRANSITION_CLASS, contentMaxWidthClass)}
				downloadingPdf={downloadingPdf}
				end={
					<DocSidebarToggle
						label={t("toggleOfferSettings")}
						storageKey={OFFER_DRAFT_DOC_SIDEBAR_KEY}
						text={t("settings")}
					/>
				}
				onDownloadPdf={handleDownloadPdf}
				{...(isReadOnly ? {} : { onMarkAsReady: handleMarkAsReady })}
				onPreviewPdf={handlePreviewPdf}
				previewLoading={previewLoading}
				saving={saving}
			/>

			<div className="flex min-h-0 flex-1 flex-col">
				<div className="min-h-0 flex-1 overflow-y-auto" onScroll={onScroll} ref={scrollRef}>
					<DocSidebarLayout
						className={cn("p-page", contentMaxWidthClass)}
						inlineMinWidth={1200}
						resizable
						sidebar={
							<Editable app="offers">
								<OfferSettingsPanel
									client={client}
									offer={offer}
									onChange={patchOfferFields}
									onDelete={() => setDeleteConfirmOpen(true)}
									onChangeClient={changeClient}
									onRefreshClientSnapshot={handleRefreshClientSnapshot}
									settingsTaxRates={normalizedEditorTaxRates}
								/>
							</Editable>
						}
						sidebarLabel={t("offerSettingsTitle")}
						storageKey={OFFER_DRAFT_DOC_SIDEBAR_KEY}
					>
						<section className="w-full space-y-4">
							<Card className="w-full" variant="paper">
								<CardContent className="space-y-5 p-6">
									<div className="grid grid-cols-1 gap-12 md:grid-cols-2">
										<div className="flex min-h-0 flex-col justify-end">
											<OfferRecipientBlock
												clientContactName={clientContactName}
												clientId={offer.client_id}
												isReadOnly={isReadOnly}
												linkedContact={linkedContact}
												offer={offer}
												onChange={patchOfferFields}
												onChangeClient={changeClient}
												onRefreshClient={offer.client_id ? handleRefreshClientSnapshot : undefined}
												showChangeClient={changeClient !== undefined}
												showLinkToClient
											/>
										</div>
										<OfferSenderBlock companyProfile={companyProfile} />
									</div>

									<OfferMetadataInline disabled={isReadOnly} offer={offer} onChange={patchOfferFields} />

									<DocumentTitleBlock
										isReadOnly={isReadOnly}
										onChange={(title) => patchOfferFields({ title })}
										placeholder={t("offerTitle")}
										value={offer.title}
									/>

									<DocumentIntroductionBlock
										content={offer.introduction ?? ""}
										documentType="offer"
										isEditing={editingIntro}
										isReadOnly={isReadOnly}
										onChange={(content) =>
											patchOfferFields({ introduction: stripHtmlTags(content).trim() === "" ? "" : content })
										}
										onEditingChange={setEditingIntro}
										resolvedContent={resolvedIntro}
										showPlaceholderHelper={!isReadOnly}
									/>

									<BlockEditor
										blocks={blocks}
										currency={offer.currency || "EUR"}
										documentStatus={offer.status}
										documentType="offer"
										isReadOnly={isReadOnly}
										offerSettings={{
											show_phase_index: offer.show_phase_index,
											phase_index_pattern: offer.phase_index_pattern,
											show_tax_per_item: offer.show_tax_per_item,
											default_tax_rate: offer.default_tax_rate,
											show_phase_totals: offer.show_phase_totals,
										}}
										onChange={setBlocks}
										taxRates={normalizedEditorTaxRates}
										units={editorUnits}
									/>

									<CommercialBlockTotals
										blocks={blocks as any}
										currency={offer.currency ?? "EUR"}
										defaultTaxRate={offer.default_tax_rate ?? tenantFallbackTaxRate}
										documentType="offer"
										hideWhenNoItems={false}
										phaseIndexPattern={offer.phase_index_pattern ?? "1."}
										showPhaseIndex={offer.show_phase_index ?? true}
										showPhaseTotals={(offer.phases_enabled ?? false) && (offer.show_phase_totals ?? false)}
										showTaxPerItem={offer.show_tax_per_item ?? true}
									/>

									<DocumentFinalNotesBlock
										content={offer.final_notes ?? ""}
										documentType="offer"
										isEditing={editingFinalNotes}
										isReadOnly={isReadOnly}
										onChange={(content: string) =>
											patchOfferFields({ final_notes: stripHtmlTags(content).trim() === "" ? "" : content })
										}
										onEditingChange={setEditingFinalNotes}
										resolvedContent={resolvedFinalNotes}
										showBorder={false}
										showPlaceholderHelper={!isReadOnly}
									/>
								</CardContent>
							</Card>
						</section>
					</DocSidebarLayout>
				</div>
			</div>

			<PdfPreviewSheet
				blob={previewBlob}
				downloadLabel={t("downloadPdf")}
				fileName={`${offer.offer_number ?? "offer"}.pdf`}
				onOpenChange={setPreviewOpen}
				open={previewOpen}
				title={offer.title ?? t("previewPdf")}
			/>

			<AlertDialog onOpenChange={setDeleteConfirmOpen} open={deleteConfirmOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{t("deleteOfferConfirm")}</AlertDialogTitle>
						<AlertDialogDescription>{t("deleteOfferConfirmDescription")}</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
						<AlertDialogAction
							className={buttonVariants({ variant: "destructive" })}
							onClick={() => {
								handleDeleteConfirmed();
							}}
						>
							{t("delete")}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
