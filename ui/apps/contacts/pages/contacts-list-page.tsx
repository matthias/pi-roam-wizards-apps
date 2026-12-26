import { Building2, User } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useCallback, useMemo, useState } from "react";
import { CONTACT_TABLE } from "../../../../logic/contact-table.ts";
import { isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { AddButton } from "../../../platform/import.tsx";
import { usePageConfig } from "../../../platform/index.tsx";
import { useNavigate, useSearchParams } from "../../../platform/router.tsx";
import { useListDisplayState } from "../../../ui-core/components/admin/list-preferences/use-list-display-state.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { DropdownMenuItem } from "../../../ui-core/components/ui/dropdown-menu.tsx";
import { useTableSelection } from "../../../ui-core/hooks/useTableSelection.ts";
import { AddOrganisationDialog } from "../components/add-organisation-dialog.tsx";
import { AddPersonDialog } from "../components/add-person-dialog.tsx";
import { BulkEditRolesModal } from "../components/bulk-edit-roles-modal.tsx";
import { ContactsBulkDeleteDialog } from "../components/contacts-bulk-delete-dialog.tsx";
import type { ContactsColumnVisibility, ContactsSortColumn } from "../components/contacts-display-dialog.tsx";
import { ContactsExportMenu } from "../components/contacts-export-menu.tsx";
import { ContactsListFilterBar } from "../components/contacts-list-filter-bar.tsx";
import { ContactsListMain } from "../components/contacts-list-main.tsx";
import { ContactsListToolbar } from "../components/contacts-list-toolbar.tsx";
import { useDeleteContactMutation } from "../contact-list-optimistic.ts";
import { parseContactsListRoleFromSearchParam, useContactsListData } from "../hooks/use-contacts-list-data.ts";
import { useContactsModuleSecondaryShellNav } from "../hooks/use-contacts-module-secondary-shell-nav.tsx";
import { CONTACTS_LIST_DISPLAY_DEFAULTS } from "../lib/contacts-list-display.ts";
import { useContactsRoleMenuQuery } from "../queries.ts";
import type { ContactType } from "../src/schema/types.ts";
import { buildContactsListToolbarLabels } from "./contacts-list-toolbar-labels.ts";

const contactsModulePageListShellSectionClassName = "flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-page";

const CONTACT_TYPES: ContactType[] = ["organisation", "person"];

export function ContactsListPage() {
	const { t, i18n } = useTranslation("contacts");
	const contactsNamespaceReady = i18n.hasLoadedNamespace("contacts");
	const navigate = useNavigate();
	const [searchParams, setSearchParams] = useSearchParams();
	const [contactKind, setContactKind] = useQueryState(
		"contact_kind",
		parseAsStringLiteral(["organisation", "person"] as const),
	);
	const [addOrganisationOpen, setAddOrganisationOpen] = useState(false);
	const [addPersonOpen, setAddPersonOpen] = useState(false);
	const [bulkEditRolesOpen, setBulkEditRolesOpen] = useState(false);
	const [bulkDeleteConfirmOpen, setBulkDeleteConfirmOpen] = useState(false);
	const [bulkDeleting, setBulkDeleting] = useState(false);
	const roleMenuQuery = useContactsRoleMenuQuery();
	const roleMenuItems = roleMenuQuery.data?.items ?? [];
	const allowedContactTypes: ContactType[] = CONTACT_TYPES;

	const display = useListDisplayState<keyof ContactsColumnVisibility, ContactsSortColumn>({
		storageKey: "contacts",
		defaults: CONTACTS_LIST_DISPLAY_DEFAULTS,
		validSortColumns: ["display_name", "legal_name", "contact_name", "email", "phone", "location", "created_at"],
	});

	const { sortBy, sortOrder, viewMode, tableSize, pageSize, columnVisibility, columnOrder, setSortBy, setSortOrder } =
		display;

	const roleFilterFromUrl = parseContactsListRoleFromSearchParam(searchParams.get("role"));

	const typeFilterFromUrl: ContactType | "" = contactKind ?? "";

	const { entities, isLoading, error, total, roleFilter, typeFilter, loadEntities, setSearch, setPage, search, page } =
		useContactsListData(
			{
				pageSize,
				sortBy,
				sortOrder,
				roleFilter: roleFilterFromUrl,
				typeFilter: typeFilterFromUrl,
			},
			t,
		);

	const deleteContactMutation = useDeleteContactMutation({
		page,
		pageSize,
		role: roleFilter || undefined,
		type: typeFilter || undefined,
		search: search.trim() || undefined,
		sortBy,
		sortOrder,
	});

	const selection = useTableSelection({ items: entities });
	const { selectedIds, handleSelectAll, handleSelectOne, clearSelection } = selection;

	const totalPages = Math.max(1, Math.ceil(total / pageSize));

	const { moduleRootCrumb } = useContactsModuleSecondaryShellNav();

	const breadcrumbs = useMemo(() => (moduleRootCrumb ? [moduleRootCrumb] : []), [moduleRootCrumb]);
	const exportMenu = useMemo(
		() => (
			<ContactsExportMenu
				baseName={`contacts-${new Date().toISOString().slice(0, 10)}`}
				columnOrder={columnOrder}
				columnVisibility={columnVisibility}
				entities={entities}
				exportCsvLabel={t("exportCsv")}
				exportLabel={t("export")}
				exportPrintLabel={t("exportPrint")}
				exportXlsLabel={t("exportXls")}
			/>
		),
		[columnOrder, columnVisibility, entities, t, contactsNamespaceReady],
	);

	const pageActions = useMemo(
		() => (
			<AddButton
				imports={{
					app: "contacts",
					cards: true,
					forAll: {
						input: "roles",
						label: t("importRoles"),
						none: t("importRolesNone"),
						options: (["client", "supplier", "partner"] as const).map((value) => ({
							value,
							label: t(`role.${value}`),
						})),
					},
					takes: CONTACT_TABLE,
					what: t("title"),
				}}
				label={t("addEntity")}
			>
				<DropdownMenuItem onClick={() => setAddOrganisationOpen(true)}>
					<Building2 className="mr-2 h-4 w-4" />
					{t("addOrganisation")}
				</DropdownMenuItem>
				<DropdownMenuItem onClick={() => setAddPersonOpen(true)}>
					<User className="mr-2 h-4 w-4" />
					{t("addPerson")}
				</DropdownMenuItem>
			</AddButton>
		),
		[t, contactsNamespaceReady],
	);

	usePageConfig({
		actions: pageActions,
		breadcrumbs,
		count: total,
		more: exportMenu,
		contentStackBackground: "paper",
	});

	const handleSearchChange = useCallback(
		(value: string) => {
			setPage(1);
			void setSearch(value === "" ? null : value);
		},
		[setPage, setSearch],
	);

	const handleSortByChange = useCallback(
		(value: ContactsSortColumn) => {
			setPage(1);
			display.setSortBy(value);
		},
		[setPage, display.setSortBy],
	);

	const handleRoleChange = useCallback(
		(role: string | "") => {
			setPage(1);
			setSearchParams((prev) => {
				const next = new URLSearchParams(prev);
				if (role) {
					next.set("role", role);
				} else {
					next.delete("role");
				}
				return next;
			});
		},
		[setPage, setSearchParams],
	);

	const handleTypeChange = useCallback(
		(nextType: ContactType | "") => {
			setPage(1);
			void setContactKind(nextType === "" ? null : nextType);
		},
		[setPage, setContactKind],
	);

	const handleSortOrderChange = useCallback(
		(value: "asc" | "desc") => {
			setPage(1);
			setSortOrder(value);
		},
		[setPage, setSortOrder],
	);

	const handlePageSizeChange = useCallback(
		(value: typeof pageSize) => {
			setPage(1);
			display.setPageSize(value);
		},
		[display.setPageSize, setPage],
	);

	const handleSortChange = useCallback(
		(column: ContactsSortColumn) => {
			setPage(1);
			if (sortBy === column) {
				setSortOrder(sortOrder === "asc" ? "desc" : "asc");
			} else {
				setSortBy(column);
			}
		},
		[sortBy, sortOrder, setSortBy, setSortOrder, setPage],
	);

	const handleAddSuccess = useCallback(() => {
		void loadEntities();
	}, [loadEntities]);

	const selectedEntities = useMemo(() => entities.filter((e) => selectedIds.has(e.id)), [entities, selectedIds]);

	const handleBulkDelete = useCallback(async () => {
		const ids = Array.from(selectedIds);
		if (ids.length === 0) {
			return;
		}
		setBulkDeleting(true);
		try {
			await Promise.all(ids.map((id) => deleteContactMutation.mutateAsync(id)));
			clearSelection();
			setBulkDeleteConfirmOpen(false);
			void loadEntities();
		} finally {
			setBulkDeleting(false);
		}
	}, [selectedIds, clearSelection, deleteContactMutation, loadEntities]);

	const handleBulkEditRolesSuccess = useCallback(() => {
		clearSelection();
		setBulkEditRolesOpen(false);
		void loadEntities();
	}, [clearSelection, loadEntities]);

	const toolbarLabels = useMemo(
		() =>
			buildContactsListToolbarLabels({
				t,
				roleMenuItems,
				selectedCount: selectedIds.size,
				total,
			}),
		[t, roleMenuItems, selectedIds.size, total],
	);

	return (
		<section className={contactsModulePageListShellSectionClassName} data-wizards-region="list">
			<div className="shrink-0 space-y-2">
				<ContactsListToolbar
					allowedContactTypes={allowedContactTypes}
					bulkDeleting={bulkDeleting}
					display={display}
					filters={
						<ContactsListFilterBar
							filterByRoleLabel={toolbarLabels.filterByRole}
							onRoleChange={handleRoleChange}
							roleAllLabel={toolbarLabels.roleAll}
							roleFilter={roleFilter}
							roleOptions={toolbarLabels.roleOptions}
						/>
					}
					labels={toolbarLabels}
					onDelete={() => setBulkDeleteConfirmOpen(true)}
					onEditRoles={() => setBulkEditRolesOpen(true)}
					onPageSizeChange={handlePageSizeChange}
					onSearchChange={handleSearchChange}
					onSortByChange={handleSortByChange}
					onSortOrderChange={handleSortOrderChange}
					onTypeChange={allowedContactTypes.length > 0 ? handleTypeChange : undefined}
					search={search}
					selection={selection}
					total={total}
					typeFilter={typeFilter}
				/>
			</div>

			<ContactsListMain
				columnOrder={columnOrder}
				columnVisibility={columnVisibility}
				entities={entities}
				error={error}
				isLoading={isLoading}
				navigate={navigate}
				onSelectAll={handleSelectAll}
				onSelectOne={handleSelectOne}
				onSortChange={handleSortChange}
				page={page}
				selectedIds={selectedIds}
				setPage={setPage}
				sortBy={sortBy}
				sortOrder={sortOrder}
				t={t}
				tableSize={tableSize}
				totalPages={totalPages}
				viewMode={viewMode}
			/>

			<AddOrganisationDialog
				onOpenChange={setAddOrganisationOpen}
				onSuccess={handleAddSuccess}
				open={addOrganisationOpen}
				t={t}
			/>
			<AddPersonDialog onOpenChange={setAddPersonOpen} onSuccess={handleAddSuccess} open={addPersonOpen} t={t} />
			<BulkEditRolesModal
				entities={selectedEntities}
				onClose={() => setBulkEditRolesOpen(false)}
				onSuccess={handleBulkEditRolesSuccess}
				open={bulkEditRolesOpen}
				t={t}
			/>
			<ContactsBulkDeleteDialog
				bulkDeleting={bulkDeleting}
				onConfirm={handleBulkDelete}
				onOpenChange={setBulkDeleteConfirmOpen}
				open={bulkDeleteConfirmOpen}
				selectedCount={selectedIds.size}
				t={t}
			/>
		</section>
	);
}
