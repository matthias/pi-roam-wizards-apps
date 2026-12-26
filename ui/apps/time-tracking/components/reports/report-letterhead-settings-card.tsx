import { Link as LinkIcon } from "lucide-react";
import { useTranslation } from "../../../../platform/i18n.ts";
import { useNavigate } from "../../../../platform/router.tsx";
import { Button } from "../../../../ui-core/components/ui/button.tsx";
import { useOrganizationProfileSettingsQuery } from "../../../organization/queries.ts";
import { senderDisplayName } from "../../lib/report-letterhead.ts";

const COMPANY_SETTINGS_PATH = "/mdl/organization-profile/settings";

export function ReportLetterheadSettingsCard() {
	const { t } = useTranslation("time-tracking");
	const navigate = useNavigate();
	const companyProfileQuery = useOrganizationProfileSettingsQuery();
	const profile = companyProfileQuery.data ?? null;
	const companyName = senderDisplayName(profile) ?? t("reports.senderFallback");
	const street = profile?.address_street?.trim() || null;
	const location = [profile?.address_zip, profile?.address_city, profile?.address_country]
		.map((part) => part?.trim())
		.filter(Boolean)
		.join(", ");

	return (
		<div className="ui-canvas-raised overflow-hidden rounded-lg bg-card p-4">
			<div className="space-y-2 text-sm">
				<div className="flex items-start gap-1">
					<p className="min-w-0 flex-1 font-semibold text-foreground">{companyName || "—"}</p>
					<div className="-mt-1 -mr-1.5 flex shrink-0">
						<Button
							className="h-6 w-6"
							onClick={() => navigate(COMPANY_SETTINGS_PATH)}
							size="icon"
							title={t("reports.viewCompanySettings")}
							type="button"
							variant="ghost"
						>
							<LinkIcon className="h-3.5 w-3.5 text-muted-foreground" />
						</Button>
					</div>
				</div>
				{street ? <p className="whitespace-pre-line text-foreground">{street}</p> : null}
				{location ? <p className="text-foreground">{location}</p> : null}
			</div>
		</div>
	);
}
