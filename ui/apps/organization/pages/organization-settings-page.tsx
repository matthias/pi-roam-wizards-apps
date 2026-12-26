import { ImagePlus } from "lucide-react";
import { useTranslation } from "../../../platform/i18n.ts";
import { showsRecord, useShownRecord } from "../../../platform/point.ts";
import { ONLY } from "../../../platform/records.ts";
import { Link } from "../../../platform/router.tsx";
import { cn } from "../../../ui-core/utils.ts";
import type { OrganizationProfileSettings } from "../api.ts";
import { OrganizationPage } from "../components/organization-tabs.tsx";
import { Pairs } from "../components/pairs.tsx";
import { CountryChoice, KindChoice, ProfileRow, ProfileText } from "../components/profile-fields.tsx";
import { ROWS, Section } from "../components/section.tsx";
import { useOrganizationProfileSettingsQuery } from "../queries.ts";

export function OrganizationSettingsPage() {
	const { t } = useTranslation("organization");
	useShownRecord("profile", ONLY);
	const { data: profile } = useOrganizationProfileSettingsQuery();
	return (
		<OrganizationPage tab="info">
			{profile === undefined ? null : (
				<div className="space-y-10" {...showsRecord("profile", ONLY)}>
					<Section hint={t("base.hint")} title={t("base.title")}>
						<div className="flex items-start gap-5">
							<div className={cn("min-w-0 flex-1", ROWS)}>
								<ProfileRow field="name" hint={t("base.name")} profile={profile} />
								<ProfileRow field="about" hint={t("base.about")} long profile={profile} />
							</div>
							<LogoPeek logo={profile.logo_url} />
						</div>
					</Section>
					<Pairs
						entity="fact"
						field="value"
						name="label"
						text="facts"
						usual={[t("facts.hours"), t("facts.area"), t("facts.founded"), t("facts.team")]}
					/>
					<Pairs entity="link" field="url" name="label" text="links" usual={["Shop", "LinkedIn", "Instagram"]} />
					<Reach profile={profile} />
					<Section hint={t("legal.hint")} title={t("legal.title")}>
						<div className={ROWS}>
							<ProfileRow field="company_type" profile={profile}>
								<KindChoice profile={profile} />
							</ProfileRow>
							<ProfileRow field="owner" profile={profile} />
							<ProfileRow field="managing_director" profile={profile} />
							<ProfileRow field="company_registration_number" profile={profile} />
							<ProfileRow field="vat_id" profile={profile} />
							<ProfileRow field="tax_number" profile={profile} />
						</div>
					</Section>
					<Section hint={t("bank.hint")} title={t("bank.title")}>
						<div className={ROWS}>
							<ProfileRow field="bank_iban" profile={profile} />
							<ProfileRow field="bank_bic" profile={profile} />
							<ProfileRow field="bank_name" profile={profile} />
							<ProfileRow field="bank_account_name" profile={profile} />
						</div>
					</Section>
				</div>
			)}
		</OrganizationPage>
	);
}

/** Address and contact. */
function Reach({ profile }: { readonly profile: OrganizationProfileSettings }) {
	const { t } = useTranslation("organization");
	return (
		<Section hint={t("reach.hint")} title={t("reach.title")}>
			<div className={ROWS}>
				<ProfileRow field="address_street" label={t("reach.address")} profile={profile}>
					<div className="space-y-0.5">
						<ProfileText field="address_street" placeholder={t("reach.street")} profile={profile} />
						<ProfileText field="address_street_2" placeholder={t("reach.street2")} profile={profile} />
						<div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2">
							<ProfileText field="address_zip" placeholder={t("reach.zip")} profile={profile} />
							<ProfileText field="address_city" placeholder={t("reach.city")} profile={profile} />
						</div>
						<CountryChoice profile={profile} />
					</div>
				</ProfileRow>
				<ProfileRow field="phone" profile={profile} />
				<ProfileRow field="email" profile={profile} />
				<ProfileRow field="website" profile={profile} />
				<ProfileRow field="imprint_url" profile={profile} />
			</div>
		</Section>
	);
}

/** The main logo, to see who this is: it is changed in Brand, where a click on it leads. */
function LogoPeek({ logo }: { readonly logo: string | null | undefined }) {
	const { t } = useTranslation("organization");
	const label = logo ? t("logos.main") : t("logos.addMain");
	return (
		<Link
			aria-label={label}
			className={cn(
				"grid size-20 shrink-0 place-items-center overflow-hidden rounded-lg border transition-colors",
				logo
					? "border-border-soft bg-background p-2 hover:border-input"
					: "border-input border-dashed text-muted-foreground hover:text-foreground",
			)}
			title={label}
			to="/mdl/organization-brand"
		>
			{logo ? <img alt="" className="max-h-full object-contain" src={logo} /> : <ImagePlus className="size-5" />}
		</Link>
	);
}
