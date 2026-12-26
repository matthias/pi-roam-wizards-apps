import { useTranslation } from "../../../../platform/i18n.ts";
import type { OrganizationProfileSettings } from "../../../organization/api.ts";
import { formatSenderAddress, senderDisplayName } from "../../lib/report-letterhead.ts";

interface ReportSenderBlockProps {
	companyProfile: OrganizationProfileSettings | null;
}

export function ReportSenderBlock({ companyProfile }: ReportSenderBlockProps) {
	const { t } = useTranslation("time-tracking");
	const companyName = senderDisplayName(companyProfile);
	const address = companyProfile ? formatSenderAddress(companyProfile) : null;
	const logoUrl = companyProfile?.logo_url?.trim() || null;
	const displayName = companyName ?? t("reports.senderFallback");

	return (
		<div className="space-y-1 text-right">
			{logoUrl ? (
				<div className="mb-2 flex justify-end">
					<img
						alt=""
						className="time-tracking-report-letterhead-logo h-12 object-contain object-right"
						height={48}
						src={logoUrl}
						width={120}
					/>
				</div>
			) : null}
			<p className="font-semibold text-base text-foreground">{displayName}</p>
			{address ? <p className="whitespace-pre-line text-right text-foreground text-sm">{address}</p> : null}
		</div>
	);
}
