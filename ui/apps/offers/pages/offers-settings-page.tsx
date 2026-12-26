import { useMemo } from "react";
import { offersApp } from "../../../../plugins/offers/app.ts";
import { RichTextEditor } from "../../../commercial-editor/commercial-core/RichTextEditor.tsx";
import { PlaceholderHelperDialog } from "../../../commercial-editor/commercial-core/shared/PlaceholderHelperDialog.tsx";
import { mergeFields } from "../../../commercial-editor/merge-document.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { useLiveDraft } from "../../../platform/live-draft.ts";
import { OwnSettings } from "../../../platform/own-settings.tsx";
import { useShownRecord } from "../../../platform/point.ts";
import { Input } from "../../../ui-core/components/ui/input.tsx";
import { Label } from "../../../ui-core/components/ui/label.tsx";
import { getOfferSettings, type OfferSettings, saveOfferSettings } from "../api.ts";
import { useOffersModuleSecondaryShellNav } from "../hooks/use-offers-module-secondary-shell-nav.tsx";
import { useOfferSettingsPageQuery } from "../queries.ts";

const DEFAULT_SETTINGS: OfferSettings = {
	offer_id_prefix: "ang-{year}-",
	offer_id_offset: 1000,
	offer_id_postfix: "",
	default_intro: "",
	default_final_notes: "",
	valid_until_days: 30,
};

export function OffersSettingsPage() {
	const { t } = useTranslation("offers");
	useShownRecord("settings", "only");
	const query = useOfferSettingsPageQuery();
	const { draft, change, saving } = useLiveDraft<OfferSettings>({
		id: "only",
		server: query.data?.settings,
		merge: mergeFields,
		save: saveOfferSettings,
		read: getOfferSettings,
	});
	const settings = draft ?? DEFAULT_SETTINGS;
	const setSettings = change;
	const error = query.error instanceof Error ? query.error.message : null;

	const { moduleRootCrumb } = useOffersModuleSecondaryShellNav();

	const breadcrumbs = useMemo(
		() => [...(moduleRootCrumb ? [moduleRootCrumb] : []), { label: t("settings") }],
		[moduleRootCrumb, t],
	);

	const pageActions = useMemo(
		() => (saving ? <span className="text-muted-foreground text-xs">{t("saving")}</span> : null),
		[saving, t],
	);

	usePageConfig({
		actions: pageActions,
		breadcrumbs,
	});

	if (draft === undefined && error === null) {
		return (
			<div className="min-h-0 flex-1 overflow-y-auto">
				<p className="wizards-late p-page text-muted-foreground text-sm">{t("loading")}</p>
			</div>
		);
	}

	return (
		<div className="min-h-0 flex-1 overflow-y-auto">
			<div className="w-full max-w-4xl space-y-8 p-page">
				<div className="space-y-3">
					<div className="space-y-1">
						<h3 className="font-semibold text-base">{t("offersSettings.offerIdConfiguration")}</h3>
						<p className="text-muted-foreground text-sm">{t("offersSettings.configureOfferNumbers")}</p>
					</div>
					<div className="ui-card-panel overflow-hidden p-4">
						<div className="flex items-end gap-3">
							<div className="flex-1 space-y-2">
								<Label htmlFor="offer_id_prefix">{t("offersSettings.prefix")}</Label>
								<Input
									id="offer_id_prefix"
									onChange={(event) =>
										setSettings((current) => ({
											...current,
											offer_id_prefix: event.target.value,
										}))
									}
									value={settings.offer_id_prefix}
								/>
							</div>
							<div className="flex-1 space-y-2">
								<Label htmlFor="offer_id_offset">{t("offersSettings.startNumber")}</Label>
								<Input
									id="offer_id_offset"
									onChange={(event) =>
										setSettings((current) => ({
											...current,
											offer_id_offset: Number.parseInt(event.target.value, 10) || 0,
										}))
									}
									type="number"
									value={settings.offer_id_offset}
								/>
							</div>
							<div className="flex-1 space-y-2">
								<Label htmlFor="offer_id_postfix">{t("offersSettings.postfixOptional")}</Label>
								<Input
									id="offer_id_postfix"
									onChange={(event) =>
										setSettings((current) => ({
											...current,
											offer_id_postfix: event.target.value,
										}))
									}
									placeholder={t("offersSettings.optional")}
									value={settings.offer_id_postfix}
								/>
							</div>
						</div>
						<p className="mt-3 text-muted-foreground text-xs">
							{t("offersSettings.preview")}:{" "}
							{settings.offer_id_prefix.replace("{year}", String(new Date().getFullYear()))}
							{settings.offer_id_offset}
							{settings.offer_id_postfix}
						</p>
					</div>
				</div>

				<div className="space-y-3">
					<div className="space-y-1">
						<h3 className="font-semibold text-base">{t("offersSettings.defaultTexts")}</h3>
						<p className="text-muted-foreground text-sm">{t("offersSettings.prefillNewOffers")}</p>
					</div>
					<div className="ui-card-panel overflow-hidden">
						<div className="p-4">
							<Label className="font-semibold text-base">{t("offersSettings.defaultIntroduction")}</Label>
							<p className="mb-2 text-muted-foreground text-sm">{t("offersSettings.shownAtBeginning")}</p>

							<RichTextEditor
								containerClassName="ui-in-place -mx-[9px] min-h-16 border px-2 py-1"
								content={settings.default_intro}
								hideHeadings
								onChange={(value) =>
									setSettings((current) => ({
										...current,
										default_intro: value,
									}))
								}
								placeholder={t("offersSettings.enterDefaultIntroduction")}
							/>
							<div className="mt-2">
								<PlaceholderHelperDialog variant="expandable" />
							</div>
						</div>
						<div className="mx-4 border-b" />
						<div className="p-4">
							<Label className="font-semibold text-base">{t("offersSettings.defaultFinalNotes")}</Label>
							<p className="mb-2 text-muted-foreground text-sm">{t("offersSettings.shownAtEnd")}</p>

							<RichTextEditor
								containerClassName="ui-in-place -mx-[9px] min-h-16 border px-2 py-1"
								content={settings.default_final_notes}
								hideHeadings
								onChange={(value) =>
									setSettings((current) => ({
										...current,
										default_final_notes: value,
									}))
								}
								placeholder={t("offersSettings.enterDefaultFinalNotes")}
							/>
							<div className="mt-2">
								<PlaceholderHelperDialog variant="expandable" />
							</div>
						</div>
					</div>
				</div>

				<div className="space-y-3">
					<div className="space-y-1">
						<h3 className="font-semibold text-base">{t("offersSettings.validityPeriod")}</h3>
						<p className="text-muted-foreground text-sm">{t("offersSettings.setDefaultValidityPeriod")}</p>
					</div>
					<div className="ui-card-panel overflow-hidden p-4">
						<div className="flex items-center justify-between gap-4">
							<div>
								<Label className="font-semibold text-base" htmlFor="valid_until_days">
									{t("offersSettings.validUntil")}
								</Label>
								<p className="text-muted-foreground text-sm">{t("offersSettings.numberOfDaysUntilExpires")}</p>
							</div>
							<Input
								className="max-w-[120px]"
								id="valid_until_days"
								onChange={(event) =>
									setSettings((current) => ({
										...current,
										valid_until_days: Number.parseInt(event.target.value, 10) || 0,
									}))
								}
								type="number"
								value={settings.valid_until_days}
							/>
						</div>
					</div>
				</div>

				<OwnSettings entity={offersApp.entities.settings!} />

				{error ? <p className="text-destructive text-sm">{error}</p> : null}
			</div>
		</div>
	);
}
