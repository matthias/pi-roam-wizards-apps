import { Merge } from "lucide-react";
import { useMemo, useState } from "react";
import { Editable, isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { showsRecord, useShownRecord } from "../../../platform/point.ts";
import { useParams } from "../../../platform/router.tsx";
import { DetailPageHeader } from "../../../ui-core/components/layout/detail-page-header.tsx";
import { DropdownMenuItem } from "../../../ui-core/components/ui/dropdown-menu.tsx";
import { ContactDetails, ContactKind } from "../components/contact-details.tsx";
import { ContactMergeDialog } from "../components/contact-merge-dialog.tsx";
import { ContactTitle } from "../components/contact-title.tsx";
import { useContactsModuleSecondaryShellNav } from "../hooks/use-contacts-module-secondary-shell-nav.tsx";
import { useContactDetailQuery } from "../queries.ts";

export function ContactDetailPage() {
	const { t } = useTranslation("contacts");
	const { id } = useParams<{ id: string }>();
	const { data: contact, isLoading, error } = useContactDetailQuery(id ?? null);
	useShownRecord("contact", contact?.id);
	const { moduleRootCrumb } = useContactsModuleSecondaryShellNav();
	const [merging, setMerging] = useState(false);
	const title = contact?.display_name || t("client");
	usePageConfig({
		breadcrumbs: useMemo(() => [moduleRootCrumb, { label: title }], [moduleRootCrumb, title]),
		contentStackBackground: "paper",
		more:
			contact && isEditable("contacts") ? (
				<DropdownMenuItem onClick={() => setMerging(true)}>
					<Merge className="mr-2 size-4" />
					{t("merge.action")}
				</DropdownMenuItem>
			) : null,
	});

	if (isLoading) return <div className="wizards-late p-page text-muted-foreground text-sm">{t("loading")}</div>;
	if (!contact)
		return (
			<div className="p-page text-muted-foreground text-sm">
				{error instanceof Error ? error.message : t("notFound")}
			</div>
		);
	return (
		<div
			className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto"
			data-wizards-region="detail"
			key={contact.id}
			{...showsRecord("contact", contact.id)}
		>
			<Editable app="contacts">
				<DetailPageHeader eyebrow={<ContactKind contact={contact} />} title={<ContactTitle contact={contact} />} />
				<div className="w-full max-w-5xl p-page pb-10">
					<ContactDetails contact={contact} />
				</div>
				<ContactMergeDialog contact={contact} onOpenChange={setMerging} open={merging} />
			</Editable>
		</div>
	);
}
