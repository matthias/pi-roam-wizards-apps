import { FileText, Plus, Trash2 } from "lucide-react";
import { parseAsStringEnum, useQueryState } from "nuqs";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { NewButton } from "../../../platform/new-button.tsx";
import { useNavigate } from "../../../platform/router.tsx";
import { AdminListCardsView } from "../../../ui-core/components/admin/list/admin-list-cards-view.tsx";
import { AdminListPagination } from "../../../ui-core/components/admin/list/admin-list-pagination.tsx";
import { AdminListTableView } from "../../../ui-core/components/admin/list/admin-list-table-view.tsx";
import { useListDisplayState } from "../../../ui-core/components/admin/list-preferences/use-list-display-state.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "../../../ui-core/components/ui/empty.tsx";
import { Skeleton } from "../../../ui-core/components/ui/skeleton.tsx";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "../../../ui-core/components/ui/table.tsx";
import { useTableSelection } from "../../../ui-core/hooks/useTableSelection.ts";
import { getContact } from "../../contacts/api/contacts.ts";
import type { OfferListItem, OfferStatus } from "../api.ts";
import { useCreateOfferMutation, useDeleteOfferMutation } from "../complex-optimistic-mutations.ts";
import { CreateOfferDialog, type CreateOfferDialogProps } from "../components/create-offer-dialog.tsx";
import { OffersCards } from "../components/offers-cards.tsx";
import {
	type OffersColumnVisibility,
	type OffersSortColumn,
	OffersTableToolbar,
} from "../components/offers-display-dialog.tsx";
import { OffersTable } from "../components/offers-table.tsx";
import { useOffersModuleSecondaryShellNav } from "../hooks/use-offers-module-secondary-shell-nav.tsx";
import { formatContactSnapshot } from "../lib/contact-snapshot.ts";
import { buildOfferCreatePayload } from "../lib/create-offer-payload.ts";
import { getOffersToolbarLabels } from "../lib/offers-toolbar-labels.ts";
import { useNextOfferNumberQuery, useOfferSettingsPageQuery, useOffersListQuery } from "../queries.ts";

const OFFERS_DISPLAY_DEFAULTS = {
	viewMode: "table" as const,
	tableSize: "normal" as const,
	sortBy: "created_at" as OffersSortColumn,
	sortOrder: "desc" as const,
	columnVisibility: {
		title: true,
		offerNumber: true,
		status: true,
		offerDate: true,
		validUntil: true,
	} satisfies OffersColumnVisibility,
	columnOrder: ["title", "offerNumber", "status", "offerDate", "validUntil"] as (keyof OffersColumnVisibility)[],
};

export function OffersListPage() {
	const { t } = useTranslation("offers");
	const navigate = useNavigate();
	const [search, setSearch] = useState("");
	const [status, setStatus] = useQueryState("status", parseAsStringEnum<OfferStatus>(["draft", "ready", "accepted"]));
	const [page, setPage] = useState(1);
	const [pageSize] = useState(25);
	const [createDialogOpen, setCreateDialogOpen] = useState(false);
	// Sidebar "+" deep link: /mdl/offers?create=1 opens the create dialog once.
	const [createParam, setCreateParam] = useQueryState("create");
	useEffect(() => {
		if (createParam) {
			setCreateDialogOpen(true);
			void setCreateParam(null);
		}
	}, [createParam, setCreateParam]);
	const [creatingOffer, setCreatingOffer] = useState(false);
	const [createError, setCreateError] = useState<string | null>(null);
	const [bulkDeleting, setBulkDeleting] = useState(false);

	const display = useListDisplayState<keyof OffersColumnVisibility, OffersSortColumn>({
		storageKey: "offers",
		defaults: OFFERS_DISPLAY_DEFAULTS,
		validSortColumns: ["title", "offer_number", "status", "offer_date", "valid_until", "created_at"],
	});

	const { sortBy, sortOrder, viewMode, tableSize, columnVisibility, columnOrder, setSortBy, setSortOrder } = display;

	const fullListParams = useMemo(
		() => ({
			page,
			pageSize,
			search: search.trim() || undefined,
			sortBy,
			sortOrder,
			status: status ?? undefined,
		}),
		[page, pageSize, search, sortBy, sortOrder, status],
	);

	const {
		data: listData,
		isLoading: loading,
		error: listError,
		refetch: refetchList,
	} = useOffersListQuery(fullListParams);

	const offers = listData?.data ?? [];
	const total = listData?.total ?? 0;
	const error = listError ? (listError instanceof Error ? listError.message : t("loadFailed")) : null;

	const settingsPageQuery = useOfferSettingsPageQuery(createDialogOpen);
	const nextNumberQuery = useNextOfferNumberQuery(createDialogOpen);

	const createMutation = useCreateOfferMutation(fullListParams);
	const deleteMutation = useDeleteOfferMutation(fullListParams);

	const nextOfferNumber = nextNumberQuery.data ?? null;
	const nextOfferNumberLoading = nextNumberQuery.isLoading;

	const selection = useTableSelection({ items: offers });
	const { selectedIds, handleSelectAll, handleSelectOne, clearSelection } = selection;

	const getOfferRoute = useCallback(
		(offer: OfferListItem) =>
			offer.status === "draft" && isEditable("offers") ? `/mdl/offers/${offer.id}/draft` : `/mdl/offers/${offer.id}`,
		[],
	);

	const { moduleRootCrumb } = useOffersModuleSecondaryShellNav();

	const breadcrumbs = useMemo(() => (moduleRootCrumb ? [moduleRootCrumb] : []), [moduleRootCrumb]);

	const handleCreateOffer = useCallback(
		async (input: Parameters<CreateOfferDialogProps["onCreate"]>[0]) => {
			const settingsData = settingsPageQuery.data;
			const nextNum = nextNumberQuery.data;
			if (!settingsData || nextNum == null) {
				return;
			}
			setCreatingOffer(true);
			try {
				const { settings, commercialSettings } = settingsData;

				const typed = (name: string) => String(input.recipient[name] ?? "").trim() || null;
				let recipient_name = typed("recipient_name");
				let recipient_address = typed("recipient_address");
				let recipient_email = typed("recipient_email");

				if (input.clientId) {
					try {
						const selectedContact = await getContact(input.clientId);
						const snapshot = formatContactSnapshot(selectedContact);
						recipient_name = snapshot.recipient_name || null;
						recipient_address = snapshot.recipient_address || null;
						recipient_email = snapshot.recipient_email || null;
					} catch {
						// Keep empty recipient fields if snapshot lookup fails.
					}
				}

				const created = await createMutation.mutateAsync(
					buildOfferCreatePayload({
						clientId: input.clientId,
						commercialSettings,
						offerNumber: nextNum,
						recipient: {
							recipient_name,
							recipient_address,
							recipient_email,
						},
						settings,
						title: input.title,
					}),
				);
				setCreateDialogOpen(false);
				navigate(`/mdl/offers/${created.id}/draft`);
			} catch (err) {
				setCreateError(err instanceof Error ? err.message : t("createOfferFailed"));
			} finally {
				setCreatingOffer(false);
			}
		},
		[createMutation, navigate, nextNumberQuery.data, settingsPageQuery.data],
	);

	const pageActions = useMemo(
		() => (
			<div className="flex items-center gap-1.5">
				<NewButton label={t("createOffer")} onClick={() => setCreateDialogOpen(true)} />
			</div>
		),
		[t],
	);
	usePageConfig({
		...(isEditable("offers") ? { actions: pageActions } : {}),
		breadcrumbs,
		count: total,
	});

	const totalPages = Math.max(1, Math.ceil(total / pageSize));

	const handleSearchChange = useCallback((value: string) => {
		setPage(1);
		setSearch(value);
	}, []);

	const handleSortByChange = useCallback(
		(value: OffersSortColumn) => {
			setPage(1);
			display.setSortBy(value);
		},
		[display.setSortBy],
	);

	const handleSortOrderChange = useCallback(
		(value: "asc" | "desc") => {
			setPage(1);
			setSortOrder(value);
		},
		[setSortOrder],
	);

	const handleSortChange = useCallback(
		(column: OffersSortColumn) => {
			setPage(1);
			if (sortBy === column) {
				setSortOrder(sortOrder === "asc" ? "desc" : "asc");
			} else {
				setSortBy(column);
			}
		},
		[sortBy, sortOrder, setSortBy, setSortOrder],
	);

	const handleStatusChange = useCallback(
		(value: OfferStatus | null) => {
			setPage(1);
			setStatus(value);
		},
		[setStatus],
	);

	const handleBulkDelete = useCallback(async () => {
		const ids = Array.from(selectedIds);
		if (ids.length === 0) {
			return;
		}
		setBulkDeleting(true);
		try {
			await Promise.all(ids.map((id) => deleteMutation.mutateAsync(id)));
			clearSelection();
			await refetchList();
		} finally {
			setBulkDeleting(false);
		}
	}, [selectedIds, clearSelection, deleteMutation, refetchList]);

	const bulkActions = isEditable("offers") && selectedIds.size > 0 && (
		<Button
			className="h-8 gap-1.5"
			disabled={bulkDeleting}
			onClick={() => handleBulkDelete()}
			size="sm"
			variant="destructive"
		>
			<Trash2 className="h-3.5 w-3.5" />
			{t("deleteSelected", { count: selectedIds.size })}
		</Button>
	);

	return (
		<section className="flex h-full min-h-0 flex-col gap-3 overflow-hidden p-page">
			<div className="shrink-0">
				<OffersTableToolbar
					bulkActions={bulkActions}
					clearSelectionLabel={t("clearSelection")}
					columnOrder={columnOrder}
					columnVisibility={columnVisibility}
					labels={getOffersToolbarLabels(t, total)}
					onClearSelection={clearSelection}
					onSearchChange={handleSearchChange}
					onSortByChange={handleSortByChange}
					onSortOrderChange={handleSortOrderChange}
					onStatusFilterChange={handleStatusChange}
					searchQuery={search}
					selectedCount={selectedIds.size}
					setColumnOrder={display.setColumnOrder}
					setColumnVisibility={display.setColumnVisibility}
					setTableSize={display.setTableSize}
					setViewMode={display.setViewMode}
					sortBy={sortBy}
					sortOrder={sortOrder}
					statusFilter={status ?? null}
					tableSize={tableSize}
					viewMode={viewMode}
				/>
			</div>

			<div className="flex min-h-0 flex-1 flex-col gap-3">
				{loading && (
					<div className="wizards-late ui-card-elevated overflow-hidden">
						<Table>
							<TableHeader>
								<TableRow>
									{columnOrder
										.filter((k) => columnVisibility[k])
										.map((key) => (
											<TableHead key={key}>
												<Skeleton className="h-4 w-20" />
											</TableHead>
										))}
								</TableRow>
							</TableHeader>
							<TableBody>
								{Array.from({ length: 8 }, (_, i) => `skeleton-${i}`).map((rowKey) => (
									<TableRow key={rowKey}>
										{columnOrder
											.filter((k) => columnVisibility[k])
											.map((key) => (
												<TableCell key={key}>
													<Skeleton className={key === "title" ? "h-4 w-32" : "h-5 w-24"} />
												</TableCell>
											))}
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				)}
				{!loading && error && <p className="text-destructive text-sm">{error}</p>}

				{!(loading || error) && offers.length > 0 && viewMode === "table" && (
					<AdminListTableView
						pagination={{
							nextLabel: t("next"),
							onNext: () => setPage((value) => Math.min(totalPages, value + 1)),
							onPrevious: () => setPage((value) => Math.max(1, value - 1)),
							page,
							pageOfLabel: t("pageOf", { page, totalPages }),
							previousLabel: t("previous"),
							totalPages,
						}}
					>
						<OffersTable
							columnOrder={columnOrder}
							columnVisibility={columnVisibility}
							getOfferRoute={getOfferRoute}
							offers={offers}
							onDataChange={() => refetchList()}
							onRowClick={(offer) => navigate(getOfferRoute(offer))}
							onSelectAll={handleSelectAll}
							onSelectOne={handleSelectOne}
							onSortChange={handleSortChange}
							selectedIds={selectedIds}
							sortBy={sortBy}
							sortOrder={sortOrder}
							tableSize={tableSize}
						/>
					</AdminListTableView>
				)}

				{!(loading || error) && offers.length > 0 && viewMode === "cards" && (
					<AdminListCardsView>
						<OffersCards
							offers={offers}
							onCardClick={(offer) => navigate(getOfferRoute(offer))}
							tableSize={tableSize}
						/>
					</AdminListCardsView>
				)}

				{!(loading || error) && offers.length === 0 && (
					<Empty>
						<EmptyHeader>
							<EmptyMedia variant="icon">
								<FileText />
							</EmptyMedia>
							<EmptyTitle>{search.trim() ? t("noSearchResults") : t("noOffers")}</EmptyTitle>
							<EmptyDescription>
								{search.trim() ? t("noSearchResultsDescription") : t("noOffersDescription")}
							</EmptyDescription>
						</EmptyHeader>
						<EmptyContent>
							{search.trim() ? (
								<Button onClick={() => handleSearchChange("")} variant="outline">
									{t("clearSearch")}
								</Button>
							) : !isEditable("offers") ? null : (
								<Button onClick={() => setCreateDialogOpen(true)}>
									<Plus className="mr-1.5 h-4 w-4" />
									{t("createOffer")}
								</Button>
							)}
						</EmptyContent>
					</Empty>
				)}

				{!(loading || error) && (offers.length === 0 || viewMode === "cards") && (
					<AdminListPagination
						nextLabel={t("next")}
						onNext={() => setPage((value) => Math.min(totalPages, value + 1))}
						onPrevious={() => setPage((value) => Math.max(1, value - 1))}
						page={page}
						pageOfLabel={t("pageOf", { page, totalPages })}
						previousLabel={t("previous")}
						totalPages={totalPages}
					/>
				)}
			</div>

			<CreateOfferDialog
				createError={createError}
				createReady={!(createDialogOpen && (settingsPageQuery.isLoading || nextNumberQuery.isLoading))}
				creating={creatingOffer}
				nextOfferNumber={nextOfferNumber}
				nextOfferNumberLoading={nextOfferNumberLoading}
				onCreate={handleCreateOffer}
				onOpenChange={(open) => {
					setCreateDialogOpen(open);
					if (!open) {
						setCreateError(null);
					}
				}}
				open={createDialogOpen}
			/>
		</section>
	);
}
