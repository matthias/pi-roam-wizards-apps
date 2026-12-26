import type { TaxRate } from "../../../commercial-editor/types.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import type { OfferListItem } from "../api.ts";
import { mapDisplaySettingPatch } from "../lib/offer-settings-mappers.ts";
import {
	type OfferClient,
	OfferSettingsBillingSection,
	OfferSettingsDangerSection,
	OfferSettingsDetailsSection,
	OfferSettingsPhasesSection,
	OfferSettingsRecipientSection,
	OfferSettingsTaxSection,
} from "./offer-settings-sections.tsx";

interface OfferSettingsPanelProps {
	client: OfferClient | undefined;
	offer: OfferListItem;
	onChange: (patch: Partial<OfferListItem>) => void;
	onDelete: () => void;
	/** Opens the page-level change-client dialog (shared with the editor). */
	onChangeClient: ((id: string | null) => void) | undefined;
	onRefreshClientSnapshot: () => Promise<void> | void;
	settingsTaxRates: TaxRate[];
}

/**
 * Offer settings sections for the draft page's doc sidebar
 * (`DocSidebarLayout` renders it inline when wide, as an overlay sheet when
 * narrow). Mounts only while the sidebar is visible.
 *
 * Change-client dialog lives on the edit page so the document recipient
 * block can open it even when this panel is unmounted.
 */
export function OfferSettingsPanel({
	offer,
	client,
	onChangeClient,
	onRefreshClientSnapshot,
	onChange,
	onDelete,
	settingsTaxRates,
}: OfferSettingsPanelProps) {
	const { t } = useTranslation("offers");

	const handleDisplaySettingChange = (
		key: "showPhaseIndex" | "phaseIndexPattern" | "showTaxPerItem" | "showPhaseTotals" | "defaultTaxRate",
		value: boolean | string | number,
	) => {
		onChange(mapDisplaySettingPatch(key, value));
	};

	return (
		<div className="flex flex-col gap-5">
			<OfferSettingsDetailsSection offer={offer} onChange={onChange} t={t} />
			<OfferSettingsRecipientSection
				client={client}
				offer={offer}
				onChange={onChange}
				onChangeClient={onChangeClient}
				onRefreshClientSnapshot={onRefreshClientSnapshot}
				t={t}
			/>
			<OfferSettingsBillingSection offer={offer} onChange={onChange} />
			<OfferSettingsTaxSection
				offer={offer}
				onChange={onChange}
				onDisplaySettingChange={handleDisplaySettingChange}
				taxRates={settingsTaxRates}
			/>
			<OfferSettingsPhasesSection
				offer={offer}
				onChange={onChange}
				onDisplaySettingChange={handleDisplaySettingChange}
			/>
			<OfferSettingsDangerSection onDelete={onDelete} />
		</div>
	);
}
