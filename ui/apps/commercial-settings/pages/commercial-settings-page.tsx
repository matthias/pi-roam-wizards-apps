import { useMemo } from "react";
import { mergeFields } from "../../../commercial-editor/merge-document.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { useLiveDraft } from "../../../platform/live-draft.ts";
import { useShownRecord } from "../../../platform/point.ts";
import { OrganizationPage } from "../../organization/components/organization-tabs.tsx";
import { type CommercialSettings, getCommercialSettings, setCommercialSettings, type Unit } from "../api.ts";
import { CurrencySection } from "../components/settings/currency-section.tsx";
import { DisciplinesSection } from "../components/settings/disciplines-section.tsx";
import { TaxRatesSection } from "../components/settings/tax-rates-section.tsx";
import { UnitsSection } from "../components/settings/units-section.tsx";
import { BUILT_IN_NO_TAX, BUILT_IN_UNIT_KEYS } from "../lib/locale-config.ts";
import { parseTaxRatesFromApi } from "../lib/parse-tax-rates.ts";
import { useCommercialSettingsQuery } from "../queries.ts";

const own = ({ name }: Unit) => !BUILT_IN_UNIT_KEYS.includes(name as (typeof BUILT_IN_UNIT_KEYS)[number]);

/** What the page shows of the settings: without what every organization has anyway. */
const toFormValues = (data: CommercialSettings) => ({
	currency: data.currency ?? "",
	currency_symbol: data.currency_symbol ?? "",
	default_locale: data.default_locale ?? "",
	no_tax_reason: data.no_tax_reason ?? "",
	number_locale: data.number_locale ?? "",
	tax_rates: parseTaxRatesFromApi(data.tax_rates).filter((r) => r.value !== 0 || r.name !== BUILT_IN_NO_TAX.name),
	units: (data.units ?? []).filter(own),
	disciplines: data.disciplines ?? [],
});
type Values = ReturnType<typeof toFormValues>;

export function CommercialSettingsPage() {
	const { t } = useTranslation("commercial-settings");
	useShownRecord("commercial", "only");
	const query = useCommercialSettingsQuery();
	const server = useMemo(() => (query.data ? toFormValues(query.data) : undefined), [query.data]);
	const { draft, change, saving } = useLiveDraft<Values>({
		id: "only",
		server,
		merge: mergeFields,
		save: async (_from, to) => {
			// A row without a name yet stays on the page, until it has one.
			if (to.currency.trim() === "") return false;
			if ([...to.tax_rates, ...to.units, ...to.disciplines].some(({ name }) => !name.trim())) return false;
			await setCommercialSettings(to);
			return true;
		},
		read: async () => toFormValues(await getCommercialSettings()),
	});
	const set =
		<K extends keyof Values>(field: K) =>
		(value: Values[K]) =>
			change((now) => ({ ...now, [field]: value }));

	return (
		<OrganizationPage
			status={saving ? <span className="mr-2 text-muted-foreground text-xs">{t("saving")}</span> : null}
			tab="pricing"
		>
			{draft === undefined ? (
				<p className="wizards-late text-muted-foreground text-sm">{t("loading")}</p>
			) : (
				<>
					<CurrencySection
						currency={draft.currency}
						currencySymbol={draft.currency_symbol}
						defaultLocale={draft.default_locale}
						numberLocale={draft.number_locale}
						onCurrencyChange={set("currency")}
						onCurrencySymbolChange={set("currency_symbol")}
						onDefaultLocaleChange={set("default_locale")}
						onNumberLocaleChange={set("number_locale")}
					/>
					<TaxRatesSection
						defaultLocale={draft.default_locale}
						noTaxReason={draft.no_tax_reason}
						onNoTaxReasonChange={set("no_tax_reason")}
						onTaxRatesChange={set("tax_rates")}
						taxRates={draft.tax_rates}
					/>
					<DisciplinesSection
						currency={draft.currency}
						disciplines={draft.disciplines}
						onDisciplinesChange={set("disciplines")}
					/>
					<UnitsSection onUnitsChange={set("units")} units={draft.units} />
				</>
			)}
		</OrganizationPage>
	);
}
