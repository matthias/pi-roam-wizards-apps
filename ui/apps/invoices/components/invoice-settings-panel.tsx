import type { TaxRate } from "../../../commercial-editor/types.ts";
import type { InvoiceListItem } from "../api.ts";
import {
	type InvoiceDisplaySettingKey,
	InvoiceSettingsDangerSection,
	InvoiceSettingsDetailsSection,
	InvoiceSettingsMetadataSection,
	InvoiceSettingsPhasesSection,
	InvoiceSettingsRecipientSection,
	InvoiceSettingsTaxSection,
} from "./invoice-settings-sections.tsx";

interface InvoiceSettingsPanelProps {
	clientName: string | undefined;
	invoice: InvoiceListItem;
	onChange: (patch: Partial<InvoiceListItem>) => void;
	onDelete: () => void;
	settingsTaxRates: TaxRate[];
}

/**
 * Invoice settings sections for the draft page's doc sidebar
 * (`DocSidebarLayout` renders it inline when wide, as an overlay sheet when
 * narrow). Mirrors the offers settings panel, scoped to the fields the
 * invoice update API actually persists. Mounts only while the sidebar is
 * visible.
 */
export function InvoiceSettingsPanel({
	invoice,
	clientName,
	onChange,
	onDelete,
	settingsTaxRates,
}: InvoiceSettingsPanelProps) {
	const handleDisplaySettingChange = (key: InvoiceDisplaySettingKey, value: boolean | string | number) => {
		if (key === "phaseIndexPattern") {
			onChange({ phaseIndexPattern: String(value) });
		} else if (key === "defaultTaxRate") {
			onChange({ defaultTaxRate: Number(value) || 0 });
		} else {
			onChange({ [key]: Boolean(value) } as Partial<InvoiceListItem>);
		}
	};

	return (
		<div className="flex flex-col gap-6">
			<InvoiceSettingsDetailsSection invoice={invoice} onChange={onChange} />
			<InvoiceSettingsRecipientSection clientName={clientName} invoice={invoice} onChange={onChange} />
			<InvoiceSettingsMetadataSection invoice={invoice} onChange={onChange} />
			<InvoiceSettingsTaxSection
				invoice={invoice}
				onDisplaySettingChange={handleDisplaySettingChange}
				taxRates={settingsTaxRates}
			/>
			<InvoiceSettingsPhasesSection
				invoice={invoice}
				onChange={onChange}
				onDisplaySettingChange={handleDisplaySettingChange}
			/>
			<InvoiceSettingsDangerSection onDelete={onDelete} />
		</div>
	);
}
