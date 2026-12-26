import { PhaseDisplaySettingsCard } from "../../../commercial-editor/commercial-core/settings/PhaseDisplaySettingsCard.tsx";
import type { TaxRate } from "../../../commercial-editor/types.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { InPlaceText } from "../../../platform/live-text.tsx";
import {
	SettingsCard,
	SettingsCardSeparator,
	SettingsInfoCard,
	SettingsSection,
} from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar-settings.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { DatePicker } from "../../../ui-core/components/ui/date-picker.tsx";
import { Input } from "../../../ui-core/components/ui/input.tsx";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../../../ui-core/components/ui/select.tsx";
import { Switch } from "../../../ui-core/components/ui/switch.tsx";
import { Textarea } from "../../../ui-core/components/ui/textarea.tsx";
import type { OfferListItem } from "../api.ts";
import { OfferNumberField } from "./offer-number-field.tsx";
import { RecipientSettingsCard } from "./recipient-settings-card.tsx";

type TFn = (key: string) => string;

export interface OfferClient {
	address_city: string | null;
	address_country: string | null;
	address_info: string | null;
	address_street: string | null;
	address_zip: string | null;
	contact_name: string;
	display_name: string;
	email: string | null;
	id: string;
	vat_id: string | null;
}

export function OfferSettingsDetailsSection({
	offer,
	onChange,
	t,
}: {
	offer: OfferListItem;
	onChange: (patch: Partial<OfferListItem>) => void;
	t: TFn;
}) {
	const detailsItems = [
		{
			label: t("offerTitle"),
			layout: "stack" as const,
			value: offer.title?.trim() ?? "-",
			action: (
				<InPlaceText
					className="-mx-2 w-[calc(100%+1rem)] font-medium"
					disabled={offer.status !== "draft"}
					field="title"
					label={t("offerTitle")}
					onChange={(title) => onChange({ title })}
					placeholder={t("offerTitlePlaceholder")}
					value={offer.title ?? ""}
				/>
			),
		},
		{
			label: t("offerNumber"),
			value: offer.offer_number,
			action: (
				<OfferNumberField
					disabled={offer.status !== "draft"}
					className="-mr-2 px-1.5 text-right font-medium"
					offerId={offer.id}
					onSave={(next) => onChange({ offer_number: next })}
					value={offer.offer_number}
				/>
			),
		},
		{ label: t("status"), value: t(`statusLabels.${offer.status}`) },
	];

	return (
		<SettingsSection description={t("settingsDetailsDescription")} title={t("settingsDetailsTitle")}>
			<SettingsInfoCard items={detailsItems} />
		</SettingsSection>
	);
}

export function OfferSettingsRecipientSection({
	offer,
	client,
	t,
	onChange,
	onChangeClient,
	onRefreshClientSnapshot,
}: {
	offer: OfferListItem;
	client: OfferClient | undefined;
	t: TFn;
	onChange: (patch: Partial<OfferListItem>) => void;
	onChangeClient: ((id: string | null) => void) | undefined;
	onRefreshClientSnapshot: () => Promise<void> | void;
}) {
	const contact = offer.client_id ? client : undefined;

	return (
		<SettingsSection title={t("recipient")}>
			<RecipientSettingsCard
				clientDetails={{
					display_name: offer.recipient_name ?? undefined,
					address: offer.recipient_address,
					contact_name: contact?.contact_name ?? null,
					email: offer.recipient_email,
					vat_id: contact?.vat_id ?? null,
				}}
				clientId={offer.client_id}
				customInfo={offer.recipient_custom_info ?? ""}
				onChangeClient={onChangeClient}
				onCustomInfoChange={(value) => onChange({ recipient_custom_info: value })}
				onRefreshClient={onRefreshClientSnapshot}
				onToggleContactEmail={() => onChange({ show_contact_email: !offer.show_contact_email })}
				onToggleContactName={() => onChange({ show_contact_name: !offer.show_contact_name })}
				showContactEmail={offer.show_contact_email}
				showContactName={offer.show_contact_name}
			/>
		</SettingsSection>
	);
}

export function OfferSettingsTaxSection({
	offer,
	onChange,
	onDisplaySettingChange,
	taxRates,
}: {
	offer: OfferListItem;
	onChange: (patch: Partial<OfferListItem>) => void;
	taxRates: TaxRate[];
	onDisplaySettingChange: (
		key: "showPhaseIndex" | "phaseIndexPattern" | "showTaxPerItem" | "showPhaseTotals" | "defaultTaxRate",
		value: boolean | string | number,
	) => void;
}) {
	const { t } = useTranslation("offers");
	const s = (key: string) => t(`offers.settings.${key}`);

	const displaySettings = {
		showPhaseIndex: offer.show_phase_index,
		phaseIndexPattern: offer.phase_index_pattern,
		showTaxPerItem: offer.show_tax_per_item,
		showPhaseTotals: offer.show_phase_totals,
		defaultTaxRate: offer.default_tax_rate,
	};

	return (
		<SettingsSection description={s("taxesSectionDescription")} title={s("taxesSectionTitle")}>
			<SettingsCard>
				<PhaseDisplaySettingsCard
					contentScope="taxOnly"
					displaySettings={displaySettings}
					documentType="offer"
					onDisplaySettingChange={onDisplaySettingChange}
					showPhaseSettings={false}
					showTaxSettings
					taxRates={taxRates}
				/>
				<SettingsCardSeparator />
				<div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
					<span className="shrink-0 text-muted-foreground text-sm">{s("noTaxReason")}</span>
					<div className="w-full min-w-0 sm:max-w-xs">
						<Input
							className="w-full"
							onChange={(event) => onChange({ no_tax_reason: event.target.value })}
							value={offer.no_tax_reason ?? ""}
						/>
					</div>
				</div>
			</SettingsCard>
		</SettingsSection>
	);
}

export function OfferSettingsPhasesSection({
	offer,
	onChange,
	onDisplaySettingChange,
}: {
	offer: OfferListItem;
	onChange: (patch: Partial<OfferListItem>) => void;
	onDisplaySettingChange: (
		key: "showPhaseIndex" | "phaseIndexPattern" | "showTaxPerItem" | "showPhaseTotals" | "defaultTaxRate",
		value: boolean | string | number,
	) => void;
}) {
	const { t } = useTranslation("offers");
	const s = (key: string) => t(`offers.settings.${key}`);

	const displaySettings = {
		defaultTaxRate: offer.default_tax_rate,
		phaseIndexPattern: offer.phase_index_pattern,
		showPhaseIndex: offer.show_phase_index,
		showPhaseTotals: offer.show_phase_totals,
		showTaxPerItem: offer.show_tax_per_item,
	};

	return (
		<SettingsSection description={s("phasesSectionDescription")} title={s("phasesSectionTitle")}>
			<SettingsCard>
				<div className="flex items-center justify-between p-4">
					<div className="min-w-0 pr-4">
						<p className="font-semibold text-sm">{s("enablePhases")}</p>
						<p className="text-muted-foreground text-sm">{s("enablePhasesDescription")}</p>
					</div>
					<Switch
						checked={offer.phases_enabled}
						onCheckedChange={(checked) => onChange({ phases_enabled: checked })}
					/>
				</div>
				<SettingsCardSeparator />
				<PhaseDisplaySettingsCard
					contentScope="phaseOnly"
					displaySettings={displaySettings}
					documentType="offer"
					onDisplaySettingChange={onDisplaySettingChange}
					showPhaseSettings
					showTaxSettings={false}
				/>
			</SettingsCard>
		</SettingsSection>
	);
}

export function OfferSettingsBillingSection({
	offer,
	onChange,
}: {
	offer: OfferListItem;
	onChange: (patch: Partial<OfferListItem>) => void;
}) {
	const { t } = useTranslation("offers");
	const s = (key: string) => t(`offers.settings.${key}`);

	return (
		<SettingsSection description={s("billingSectionDescription")} title={s("billingSectionTitle")}>
			<SettingsCard>
				<div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
					<span className="shrink-0 text-muted-foreground text-sm">{t("yourReference")}</span>
					<div className="w-full min-w-0 sm:max-w-xs">
						<Input
							className="w-full"
							onChange={(event) => onChange({ reference: event.target.value })}
							placeholder={t("referencePlaceholder")}
							value={offer.reference ?? ""}
						/>
					</div>
				</div>
				<SettingsCardSeparator />
				<div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
					<span className="shrink-0 text-muted-foreground text-sm">{t("offerDate")}</span>
					<div className="w-full min-w-0 sm:max-w-xs">
						<DatePicker
							className="w-full"
							onChange={(next) => onChange({ offer_date: next })}
							value={offer.offer_date ?? null}
						/>
					</div>
				</div>
				<SettingsCardSeparator />
				<div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
					<span className="shrink-0 text-muted-foreground text-sm">{t("validUntil")}</span>
					<div className="w-full min-w-0 sm:max-w-xs">
						<DatePicker
							className="w-full"
							onChange={(next) => onChange({ valid_until: next })}
							value={offer.valid_until ?? null}
						/>
					</div>
				</div>
				<SettingsCardSeparator />
				<div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
					<span className="shrink-0 text-muted-foreground text-sm">{s("billingType")}</span>
					<div className="w-full min-w-0 sm:max-w-xs">
						<Select
							onValueChange={(value) =>
								onChange({
									billing_type: value as OfferListItem["billing_type"],
								})
							}
							value={offer.billing_type}
						>
							<SelectTrigger className="w-full">
								<SelectValue placeholder={s("billingTypePlaceholder")}>
									{offer.billing_type === "fixed_price"
										? s("billingTypeFixed")
										: offer.billing_type === "time_and_materials"
											? s("billingTypeTime")
											: offer.billing_type === "retainer"
												? s("billingTypeRetainer")
												: offer.billing_type === "recurring"
													? s("billingTypeRecurring")
													: s("billingTypePlaceholder")}
								</SelectValue>
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="fixed_price">{s("billingTypeFixed")}</SelectItem>
								<SelectItem value="time_and_materials">{s("billingTypeTime")}</SelectItem>
								<SelectItem value="retainer">{s("billingTypeRetainer")}</SelectItem>
								<SelectItem value="recurring">{s("billingTypeRecurring")}</SelectItem>
							</SelectContent>
						</Select>
					</div>
				</div>
				{offer.billing_type === "retainer" || offer.billing_type === "recurring" ? (
					<>
						<SettingsCardSeparator />
						<div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
							<span className="shrink-0 text-muted-foreground text-sm">{s("billingInterval")}</span>
							<div className="w-full min-w-0 sm:max-w-xs">
								<Select
									onValueChange={(value) =>
										onChange({
											billing_interval: value as OfferListItem["billing_interval"],
										})
									}
									value={offer.billing_interval ?? "monthly"}
								>
									<SelectTrigger className="w-full">
										<SelectValue>
											{(offer.billing_interval ?? "monthly") === "quarterly"
												? s("billingIntervalQuarterly")
												: (offer.billing_interval ?? "monthly") === "yearly"
													? s("billingIntervalYearly")
													: s("billingIntervalMonthly")}
										</SelectValue>
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="monthly">{s("billingIntervalMonthly")}</SelectItem>
										<SelectItem value="quarterly">{s("billingIntervalQuarterly")}</SelectItem>
										<SelectItem value="yearly">{s("billingIntervalYearly")}</SelectItem>
									</SelectContent>
								</Select>
							</div>
						</div>
					</>
				) : null}
			</SettingsCard>
		</SettingsSection>
	);
}

export function OfferSettingsDangerSection({ onDelete }: { onDelete: () => void }) {
	const { t } = useTranslation("offers");
	const s = (key: string) => t(`offers.settings.${key}`);

	return (
		<SettingsSection title={s("dangerZoneTitle")}>
			<section className="rounded-md border border-destructive/40 bg-destructive/10 p-4">
				<p className="font-medium text-destructive text-sm">{s("deleteOfferCardTitle")}</p>
				<p className="mt-1 text-muted-foreground text-xs">{s("deleteOfferCardHint")}</p>
				<Button className="mt-3" onClick={onDelete} variant="destructive">
					{s("deleteOfferCardTitle")}
				</Button>
			</section>
		</SettingsSection>
	);
}
