import { invoicesApp } from "../../../../plugins/invoices/app.ts";
import { PhaseDisplaySettingsCard } from "../../../commercial-editor/commercial-core/settings/PhaseDisplaySettingsCard.tsx";
import type { TaxRate } from "../../../commercial-editor/types.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { LiveFields } from "../../../platform/live-fields.tsx";
import { InPlaceText } from "../../../platform/live-text.tsx";
import { isThere } from "../../../platform/records.ts";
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
import { ClientLine } from "../../contacts/components/client-line.tsx";
import type { InvoiceListItem } from "../api.ts";
import { recipientDetailsFromSnapshot } from "../lib/invoice-recipient.ts";
import { RECIPIENT } from "./create-invoice-dialog.tsx";

/** The camelCase display keys shared with `PhaseDisplaySettingsCard`. They map
 *  1:1 onto `InvoiceUpdateInput`, so no snake_case translation is needed. */
export type InvoiceDisplaySettingKey =
	| "showPhaseIndex"
	| "phaseIndexPattern"
	| "showTaxPerItem"
	| "showPhaseTotals"
	| "defaultTaxRate";

function displaySettingsOf(invoice: InvoiceListItem) {
	return {
		showPhaseIndex: invoice.showPhaseIndex ?? true,
		phaseIndexPattern: invoice.phaseIndexPattern ?? "1.",
		showTaxPerItem: invoice.showTaxPerItem ?? false,
		showPhaseTotals: invoice.showPhaseTotals ?? false,
		defaultTaxRate: invoice.defaultTaxRate ?? 20,
	};
}

export function InvoiceSettingsDetailsSection({
	invoice,
	onChange,
}: {
	invoice: InvoiceListItem;
	onChange: (patch: Partial<InvoiceListItem>) => void;
}) {
	const { t } = useTranslation("invoices");
	const items = [
		{
			label: t("invoiceTitle"),
			layout: "stack" as const,
			value: invoice.title,
			action: (
				<InPlaceText
					className="-mx-2 w-[calc(100%+1rem)] font-medium"
					field="title"
					label={t("invoiceTitle")}
					onChange={(title) => onChange({ title })}
					value={invoice.title ?? ""}
				/>
			),
		},
		{ label: t("number"), value: invoice.number || t("numberWhenIssued") },
		{ label: t("statusLabel"), value: t(`status.${invoice.status}`) },
	];
	return (
		<SettingsSection description={t("settingsDetailsDescription")} title={t("settingsDetailsTitle")}>
			<SettingsInfoCard items={items} />
		</SettingsSection>
	);
}

export function InvoiceSettingsRecipientSection({
	invoice,
	clientName,
	onChange,
}: {
	invoice: InvoiceListItem;
	clientName: string | undefined;
	onChange: (patch: Partial<InvoiceListItem>) => void;
}) {
	const { t } = useTranslation("invoices");
	const details = recipientDetailsFromSnapshot(invoice.recipientSnapshot);
	const chooses = isThere("contacts");
	return (
		<SettingsSection title={t("recipient")}>
			<SettingsCard className="p-4">
				{chooses ? (
					<ClientLine
						className="pb-2 font-medium text-sm"
						clientId={invoice.clientId}
						name={invoice.clientId ? clientName : null}
						none={t("noClientSelected")}
						onChange={(clientId) => onChange({ clientId })}
					/>
				) : null}
				<LiveFields
					always={RECIPIENT}
					entity={invoicesApp.entities.invoice!}
					fields={RECIPIENT}
					name="invoice"
					row={{
						id: invoice.id,
						recipient_name: details.display_name ?? null,
						recipient_email: details.email,
						recipient_street: details.address_street,
						recipient_zip: details.address_zip,
						recipient_city: details.address_city,
						recipient_country: details.address_country,
						recipient_vat_id: details.vat_id,
					}}
					writes
				/>
			</SettingsCard>
		</SettingsSection>
	);
}

export function InvoiceSettingsMetadataSection({
	invoice,
	onChange,
}: {
	invoice: InvoiceListItem;
	onChange: (patch: Partial<InvoiceListItem>) => void;
}) {
	const { t } = useTranslation("invoices");
	return (
		<SettingsSection description={t("settingsMetadataDescription")} title={t("settingsMetadataTitle")}>
			<SettingsCard>
				<Row label={t("yourReference")}>
					<Input
						className="w-full"
						onChange={(e) => onChange({ reference: e.target.value })}
						placeholder={t("referencePlaceholder")}
						value={invoice.reference ?? ""}
					/>
				</Row>
				<SettingsCardSeparator />
				<Row label={t("invoiceDate")}>
					<DatePicker
						className="w-full"
						onChange={(next) => onChange({ date: next ?? invoice.date })}
						value={invoice.date ?? null}
					/>
				</Row>
				<SettingsCardSeparator />
				<Row label={t("servicePeriod")}>
					<Input
						className="w-full"
						onChange={(e) => onChange({ servicePeriod: e.target.value })}
						placeholder={t("servicePeriodPlaceholder")}
						value={invoice.servicePeriod ?? ""}
					/>
				</Row>
				<SettingsCardSeparator />
				<Row label={t("dueDate")}>
					<DatePicker
						className="w-full"
						onChange={(next) => onChange({ dueDate: next ?? invoice.dueDate })}
						value={invoice.dueDate ?? null}
					/>
				</Row>
			</SettingsCard>
		</SettingsSection>
	);
}

export function InvoiceSettingsTaxSection({
	invoice,
	onDisplaySettingChange,
	taxRates,
}: {
	invoice: InvoiceListItem;
	onDisplaySettingChange: (key: InvoiceDisplaySettingKey, value: boolean | string | number) => void;
	taxRates: TaxRate[];
}) {
	const { t } = useTranslation("invoices");
	return (
		<SettingsSection description={t("settingsTaxDescription")} title={t("settingsTaxTitle")}>
			<SettingsCard>
				<PhaseDisplaySettingsCard
					contentScope="taxOnly"
					displaySettings={displaySettingsOf(invoice)}
					documentType="invoice"
					onDisplaySettingChange={onDisplaySettingChange}
					showPhaseSettings={false}
					showTaxSettings
					taxRates={taxRates}
				/>
			</SettingsCard>
		</SettingsSection>
	);
}

export function InvoiceSettingsPhasesSection({
	invoice,
	onChange,
	onDisplaySettingChange,
}: {
	invoice: InvoiceListItem;
	onChange: (patch: Partial<InvoiceListItem>) => void;
	onDisplaySettingChange: (key: InvoiceDisplaySettingKey, value: boolean | string | number) => void;
}) {
	const { t } = useTranslation("invoices");
	return (
		<SettingsSection description={t("settingsPhasesDescription")} title={t("settingsPhasesTitle")}>
			<SettingsCard>
				<div className="flex items-center justify-between p-4">
					<div className="min-w-0 pr-4">
						<p className="font-semibold text-sm">{t("enablePhases")}</p>
						<p className="text-muted-foreground text-sm">{t("enablePhasesDescription")}</p>
					</div>
					<Switch
						checked={invoice.phasesEnabled ?? false}
						onCheckedChange={(checked) => onChange({ phasesEnabled: checked })}
					/>
				</div>
				<SettingsCardSeparator />
				<PhaseDisplaySettingsCard
					contentScope="phaseOnly"
					displaySettings={displaySettingsOf(invoice)}
					documentType="invoice"
					onDisplaySettingChange={onDisplaySettingChange}
					showPhaseSettings
					showTaxSettings={false}
				/>
			</SettingsCard>
		</SettingsSection>
	);
}

export function InvoiceSettingsDangerSection({ onDelete }: { onDelete: () => void }) {
	const { t } = useTranslation("invoices");
	return (
		<SettingsSection title={t("dangerZoneTitle")}>
			<section className="rounded-md border border-destructive/40 bg-destructive/10 p-4">
				<p className="font-medium text-destructive text-sm">{t("deleteInvoiceTitle")}</p>
				<p className="mt-1 text-muted-foreground text-xs">{t("deleteInvoiceHint")}</p>
				<Button className="mt-3" onClick={onDelete} variant="destructive">
					{t("deleteInvoiceTitle")}
				</Button>
			</section>
		</SettingsSection>
	);
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
			<span className="shrink-0 text-muted-foreground text-sm">{label}</span>
			<div className="w-full min-w-0 sm:max-w-xs">{children}</div>
		</div>
	);
}
