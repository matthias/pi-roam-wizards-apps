import { useTranslation } from "../../../platform/i18n.ts";
import { told } from "../../../platform/lists.ts";
import { showsRecord, useShownRecord } from "../../../platform/point.ts";
import { ONLY } from "../../../platform/records.ts";
import { Colors } from "../brand/colors.tsx";
import { Assets, Logos } from "../brand/files.tsx";
import { Typography } from "../brand/typography.tsx";
import { OrganizationPage } from "../components/organization-tabs.tsx";
import { Voice } from "../components/pairs.tsx";
import { ProfileRow } from "../components/profile-fields.tsx";
import { ROWS, Section } from "../components/section.tsx";
import { useOrganizationProfileSettingsQuery, useUploadOrganizationLogoMutation } from "../queries.ts";

export function BrandPage() {
	const { t } = useTranslation("organization");
	useShownRecord("profile", ONLY);
	const { data: profile } = useOrganizationProfileSettingsQuery();
	const logo = useUploadOrganizationLogoMutation();
	return (
		<OrganizationPage tab="brand">
			{profile === undefined ? null : (
				<>
					<Section hint={t("identity.hint")} title={t("identity.title")}>
						<div className={ROWS} {...showsRecord("profile", ONLY)}>
							<ProfileRow field="brand_name" hint={t("identity.name")} profile={profile} />
							<ProfileRow field="tag_line" hint={t("identity.claim")} profile={profile} />
						</div>
					</Section>
					<Logos main={profile.logo_url} onMain={(file) => void told(logo.mutateAsync(file))} />
					<Colors />
					<Typography sample={profile.tag_line || profile.brand_name || profile.name || t("type.sample")} />
					<Assets />
					<Voice />
				</>
			)}
		</OrganizationPage>
	);
}
