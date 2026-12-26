import { useEffect, useMemo, useState } from "react";
import { calculateTotals } from "../../../commercial-editor/calculations.ts";
import type { CommercialBlock } from "../../../commercial-editor/commercial-core/types/blocks.ts";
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
import { Skeleton } from "../../../ui-core/components/ui/skeleton.tsx";
import { AnimatedDownloadIcon } from "../../../ui-icons/animated/icons/animated-download-icon.tsx";
import { ClientLine } from "../../contacts/components/client-line.tsx";
import type { OfferBillingPlan, OfferBlock, OfferListItem } from "../api.ts";
import { useCreateOfferVersionMutation } from "../complex-optimistic-mutations.ts";
import { DocumentHeader } from "../components/document-header.tsx";
import { DocumentTitle } from "../components/document-title.tsx";
import { OfferAcceptedState } from "../components/offer-accepted-state.tsx";
import { OfferReadyState } from "../components/offer-ready-state.tsx";
import { OfferStatusBadge } from "../components/offer-status-badge.tsx";
import { OfferStatusStepper } from "../components/offer-status-stepper.tsx";
import { useOffersModuleSecondaryShellNav } from "../hooks/use-offers-module-secondary-shell-nav.tsx";
import { saveOfferPdf } from "../lib/offer-pdf.ts";
import { useScrollCollapse } from "../lib/use-scroll-collapse.ts";
import { useUpdateOfferMutation } from "../optimistic-mutations.ts";
import { useOfferClientQuery, useOfferDetailPageQuery, useOfferVersionsQuery } from "../queries.ts";
import { OfferEditPage } from "./offer-edit-page.tsx";

function toCommercialBlocks(blocks: OfferBlock[]): CommercialBlock[] {
	return blocks.map((block) => ({
		id: block.id,
		type: block.type,
		content: block.content_json,
		order_index: block.order_index,
	}));
}

/**
 * The offer, as a page or embedded in a host pane.
 *
 * `embedded` suppresses what is route-shaped or duplicated by the host frame:
 * the id arrives as a prop, the draft redirect stays put (it would eject the
 * reader from the pane they opened), the module's secondary nav stays out of
 * the host's column, and the `DocumentHeader` gives way — the offer's name is
 * on the node the reader clicked. The topbar keeps its breadcrumb and the PDF
 * action, which are the way back out to the full document.
 *
 * **The phase still picks the view.** Suppressing the redirect must not mean
 * showing the wrong thing: a draft renders the DRAFT EDITOR here, the same
 * component the redirect would have landed on.
 */
export function OfferDetailPage(props?: { embedded?: boolean; offerId?: string }) {
	const embedded = props?.embedded ?? false;
	const { t } = useTranslation("offers");
	const navigate = useNavigate();
	const routeParams = useParams<{ id: string }>();
	const id = props?.offerId ?? routeParams.id;

	const { data, isLoading: loading } = useOfferDetailPageQuery(id ?? null);
	const { data: versions = [] } = useOfferVersionsQuery(id ?? null);
	const updateMutation = useUpdateOfferMutation(id ?? "");
	const createVersionMutation = useCreateOfferVersionMutation();
	const [actionBusy, setActionBusy] = useState(false);
	const [downloadingPdf, setDownloadingPdf] = useState(false);
	const { collapsed: headerCollapsed, onScroll, scrollRef } = useScrollCollapse();

	const offer = data?.offer ?? null;
	const { data: client } = useOfferClientQuery(offer?.client_id);
	const blocks = useMemo(() => toCommercialBlocks(data?.blocks ?? []), [data?.blocks]);

	useEffect(() => {
		// Embedded, the host owns the URL: redirecting a draft would navigate the
		// reader out of the pane they opened it in.
		if (!embedded && offer?.status === "draft" && isEditable("offers")) {
			navigate(`/mdl/offers/${offer.id}/draft`, { replace: true });
		}
	}, [embedded, offer?.id, offer?.status, navigate]);

	const totals = useMemo(
		() => calculateTotals(blocks, offer?.default_tax_rate ?? 20),
		[blocks, offer?.default_tax_rate],
	);
	const positionCount = blocks.filter((b) => b.type === "line_item").length;
	const blockCount = blocks.length - positionCount;

	const clientName = offer?.client_id
		? (client?.display_name ?? offer.recipient_name ?? "—")
		: (offer?.recipient_name ?? "—");
	const clientContactName = offer?.client_id ? (client?.contact_name ?? null) : null;

	const { moduleRootCrumb } = useOffersModuleSecondaryShellNav();

	const breadcrumbs = useMemo(
		() => [...(moduleRootCrumb ? [moduleRootCrumb] : []), { label: offer?.title ?? t("detail") }],
		[moduleRootCrumb, offer?.title, t],
	);
	const actions = useMemo(
		() => (
			<Button
				className={topbarIconButtonClassName}
				disabled={downloadingPdf || !id}
				onClick={async () => {
					if (!id) {
						return;
					}
					setDownloadingPdf(true);
					try {
						await saveOfferPdf(id, `${offer?.offer_number ?? "offer"}.pdf`);
					} finally {
						setDownloadingPdf(false);
					}
				}}
				size="sm"
				variant="outline"
			>
				<AnimatedDownloadIcon className="mr-1.5" play={downloadingPdf ? "always" : "hover"} size="sm" />
				<TopbarActionLabel>{t("downloadPdf")}</TopbarActionLabel>
			</Button>
		),
		[downloadingPdf, id, offer?.offer_number, t],
	);
	usePageConfig({
		actions,
		breadcrumbs,
		contentStackBackground: "paper",
		// Embedded: the host owns the secondary column, and there is no
		// DocumentHeader for a transparent topbar to blend into or float over.
		...(embedded ? {} : {}),
	});
	useShownRecord("offer", offer?.id);

	const runAction = async (fn: () => Promise<unknown> | unknown) => {
		setActionBusy(true);
		try {
			await fn();
		} finally {
			setActionBusy(false);
		}
	};

	const handleCreateVersion = () =>
		runAction(async () => {
			if (!id) {
				return;
			}
			const created = await createVersionMutation.mutateAsync(id);
			navigate(`/mdl/offers/${created.id}/draft`);
		});

	if (loading || !offer) {
		return (
			<div className="wizards-late flex min-h-0 flex-1 flex-col overflow-hidden">
				{embedded ? null : (
					<DocumentHeader>
						<Skeleton className="h-4 w-32" />
						<Skeleton className="h-8 w-64" />
						<Skeleton className="h-8 w-full max-w-md" />
					</DocumentHeader>
				)}
				<div className="min-h-0 flex-1 overflow-y-auto">
					<section className="w-full max-w-5xl space-y-4 p-page">
						<Skeleton className="h-24 w-full" />
						<Skeleton className="h-64 w-full" />
					</section>
				</div>
			</div>
		);
	}

	// The phase picks the view, exactly as the route does — a draft's route
	// redirects to the editor, so embedded a draft IS the editor. Rendering the
	// ready state instead would announce "Approved" over an unapproved offer.
	if (offer.status === "draft") {
		return <OfferEditPage embedded={embedded} offerId={offer.id} />;
	}

	const summaryProps = {
		blockCount,
		companyName: clientName ?? "—",
		contactName: clientContactName,
		gross: totals.gross,
		net: totals.net,
		offer,
		positionCount,
	};

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-hidden" {...showsRecord("offer", offer.id)}>
			{embedded ? null : (
				<DocumentHeader collapsed={headerCollapsed} compactStatus={<OfferStatusBadge status={offer.status} />}>
					<ClientLine
						className="text-muted-foreground text-xs sm:text-sm"
						clientId={offer.client_id}
						name={clientName}
						none={t("noClientSelected")}
					/>
					<DocumentTitle
						isReadOnly={!isEditable("offers")}
						onChange={(title) => updateMutation.mutate({ title } as Partial<OfferListItem>)}
						placeholder={t("offerTitle")}
						value={offer.title}
					/>
					<OfferStatusStepper status={offer.status} />
				</DocumentHeader>
			)}

			<div className="min-h-0 flex-1 overflow-y-auto" onScroll={onScroll} ref={scrollRef}>
				{offer.status === "accepted" ? (
					<OfferAcceptedState
						{...summaryProps}
						busy={actionBusy || !isEditable("offers")}
						onMarkSigned={() =>
							updateMutation.mutate({
								contract_signed_at: new Date().toISOString(),
							})
						}
						onOpenVersion={(versionId) => navigate(`/mdl/offers/${versionId}`)}
						onSaveBillingPlan={(plan: OfferBillingPlan) => updateMutation.mutateAsync({ billing_plan: plan })}
						onSaveContractNotes={(value) => updateMutation.mutate({ contract_notes: value })}
						onUploadContractFile={(fileName) => updateMutation.mutate({ contract_file_path: fileName })}
						versions={versions}
					/>
				) : (
					<OfferReadyState
						{...summaryProps}
						busy={actionBusy || !isEditable("offers")}
						onCreateVersion={handleCreateVersion}
						onMarkAccepted={() => updateMutation.mutate({ status: "accepted" })}
						onMarkSent={() => updateMutation.mutate({ sent_at: new Date().toISOString() })}
						onOpenVersion={(versionId) => navigate(`/mdl/offers/${versionId}`)}
						onReopenDraft={() =>
							runAction(async () => {
								await updateMutation.mutateAsync({ status: "draft" });
								navigate(`/mdl/offers/${offer.id}/draft`);
							})
						}
						onSaveInternalNotes={(value) => updateMutation.mutate({ internal_notes: value })}
						versions={versions}
					/>
				)}
			</div>
		</div>
	);
}
