import { useTranslation } from "../../../../platform/i18n.ts";
import { useReportRecipientContact } from "../../hooks/use-report-recipient-contact.ts";
import { formatRecipientAddress } from "../../lib/report-letterhead.ts";

interface ReportRecipientBlockProps {
	clientId?: string | null;
	clientLabels: string[];
	customInfo?: string;
	showContactEmail?: boolean;
	showContactName?: boolean;
}

export function ReportRecipientBlock({
	clientId,
	clientLabels,
	customInfo = "",
	showContactEmail = true,
	showContactName = true,
}: ReportRecipientBlockProps) {
	const { t } = useTranslation("time-tracking");
	const contactQuery = useReportRecipientContact({ clientId, clientLabels });
	const names = clientLabels.map((label) => label.trim()).filter(Boolean);

	const contact = contactQuery.data ?? null;
	const companyName = contact?.display_name?.trim() || (names.length > 0 ? names.join(", ") : null);
	const address = contact ? formatRecipientAddress(contact) : null;
	const contactName = contact?.contact_name?.trim() || null;
	const distinctContactName =
		contactName != null && companyName != null && contactName.toLowerCase() !== companyName.toLowerCase();
	const email = contact?.email?.trim() || null;
	const extra = customInfo.trim();

	return (
		<div className="space-y-1">
			<p className="mb-2 text-muted-foreground text-xs uppercase tracking-wide">{t("reports.recipient")}</p>
			<p className="font-semibold text-base text-foreground">{companyName ?? "—"}</p>
			{address ? <p className="whitespace-pre-line text-foreground text-sm">{address}</p> : null}
			{showContactName && distinctContactName ? <p className="mt-2 text-foreground text-sm">{contactName}</p> : null}
			{showContactEmail && email ? <p className="text-foreground text-sm">{email}</p> : null}
			{extra ? <p className="mt-2 whitespace-pre-line text-foreground text-sm">{extra}</p> : null}
		</div>
	);
}
