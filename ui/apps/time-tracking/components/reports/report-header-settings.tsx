import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "../../../../platform/i18n.ts";
import { recordsOf } from "../../../../platform/records.ts";
import { Checkbox } from "../../../../ui-core/components/ui/checkbox.tsx";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../../../../ui-core/components/ui/collapsible.tsx";
import { cn } from "../../../../ui-core/utils.ts";
import { useReportRecipientContact } from "../../hooks/use-report-recipient-contact.ts";
import type { ReportBuilderState } from "../../lib/report-url-state.ts";
import { ReportLetterheadSettingsCard } from "./report-letterhead-settings-card.tsx";
import { ReportRecipientSettingsCard } from "./report-recipient-settings-card.tsx";

interface ReportHeaderSettingsProps {
	clientLabels: string[];
	onChange: (next: ReportBuilderState) => void;
	state: ReportBuilderState;
}

export function ReportHeaderSettings({ clientLabels, onChange, state }: ReportHeaderSettingsProps) {
	const { t } = useTranslation("time-tracking");
	const recipientQuery = useReportRecipientContact({
		clientId: state.recipient_client_id,
		clientLabels,
	});
	const [recipientOpen, setRecipientOpen] = useState(false);

	const contact = recipientQuery.data ?? null;
	const names = clientLabels.map((label) => label.trim()).filter(Boolean);
	const displayName = contact?.display_name?.trim() || (names.length === 1 ? names[0] : names.join(", ")) || "";

	const clientDetails = {
		display_name: displayName,
		address_street: [contact?.address_street, contact?.address_info].filter(Boolean).join("\n"),
		address_zip: contact?.address_zip ?? null,
		address_city: contact?.address_city ?? null,
		address_country: contact?.address_country ?? null,
		contact_name: contact?.contact_name ?? null,
		email: contact?.email ?? null,
		vat_id: contact?.vat_id ?? null,
	};

	const resolvedClientId = contact?.id ?? state.recipient_client_id;

	const patch = (partial: Partial<ReportBuilderState>) => {
		onChange({ ...state, ...partial });
	};

	return (
		<div className="space-y-2">
			<div className="space-y-0.5">
				<h3 className="font-semibold text-sm">{t("reports.settings.header")}</h3>
			</div>
			<div className="ui-card-raised space-y-3 rounded-lg bg-card p-3">
				<label className="flex cursor-pointer items-center gap-2 text-sm">
					<Checkbox
						checked={state.show_company_letterhead}
						onCheckedChange={(checked) => patch({ show_company_letterhead: checked === true })}
					/>
					<span>{t("reports.settings.showCompanyLetterhead")}</span>
				</label>
				{state.show_company_letterhead ? <ReportLetterheadSettingsCard /> : null}

				<label className="flex cursor-pointer items-center gap-2 text-sm">
					<Checkbox
						checked={state.show_client_as_recipient}
						onCheckedChange={(checked) => patch({ show_client_as_recipient: checked === true })}
					/>
					<span>{t("reports.settings.showClientAsRecipient")}</span>
				</label>

				{state.show_client_as_recipient ? (
					recordsOf("contacts") ? (
						<Collapsible onOpenChange={setRecipientOpen} open={recipientOpen}>
							<CollapsibleTrigger className="flex items-center gap-1 rounded-sm text-left outline-none hover:opacity-85">
								<span className="font-semibold text-sm">{t("reports.recipient")}</span>
								<ChevronDown
									aria-hidden
									className={cn(
										"size-3.5 shrink-0 text-muted-foreground transition-transform",
										recipientOpen && "rotate-180",
									)}
								/>
							</CollapsibleTrigger>
							<CollapsibleContent className="pt-1.5">
								<ReportRecipientSettingsCard
									canManageClient
									clientDetails={clientDetails}
									clientId={resolvedClientId}
									customInfo={state.recipient_custom_info}
									onChangeClient={(id) => patch({ recipient_client_id: id, show_client_as_recipient: true })}
									onCustomInfoChange={(value) => patch({ recipient_custom_info: value })}
									onRefreshClient={resolvedClientId ? recipientQuery.refresh : undefined}
									onToggleContactEmail={() => patch({ show_contact_email: !state.show_contact_email })}
									onToggleContactName={() => patch({ show_contact_name: !state.show_contact_name })}
									showContactEmail={state.show_contact_email}
									showContactName={state.show_contact_name}
								/>
							</CollapsibleContent>
						</Collapsible>
					) : (
						<p className="text-muted-foreground text-xs">{t("reports.contactsModuleUnavailable")}</p>
					)
				) : null}
			</div>
		</div>
	);
}
