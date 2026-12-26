import { useMemo, useState } from "react";
import { mergeFields, same } from "../../../commercial-editor/merge-document.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { useLiveDraft } from "../../../platform/live-draft.ts";
import { useShownRecord } from "../../../platform/point.ts";
import { setContactsRoleMenuConfig } from "../api/role-menu-settings.ts";
import { type ContactSettings, setContactSettings } from "../api/settings.ts";
import { ContactLanguagesSection } from "../components/settings/contact-languages-section.tsx";
import { IdFormatSection } from "../components/settings/id-format-section.tsx";
import { RoleCategoriesSection } from "../components/settings/role-categories-section.tsx";
import { useContactsModuleSecondaryShellNav } from "../hooks/use-contacts-module-secondary-shell-nav.tsx";
import { type ContactSettingsPageData, getContactSettingsPage, useContactSettingsPageQuery } from "../queries.ts";

export function ContactsSettingsPage() {
	const { t } = useTranslation("contacts");
	useShownRecord("settings", "only");
	const query = useContactSettingsPageQuery();
	const { draft, change, saving } = useLiveDraft<ContactSettingsPageData>({
		id: "only",
		server: query.data,
		merge: mergeFields,
		save: async (from, to) => {
			if (same(from, to)) return false;
			if (!same(from.settings, to.settings)) await setContactSettings(to.settings);
			if (!same(from.roleMenuConfig, to.roleMenuConfig)) await setContactsRoleMenuConfig(to.roleMenuConfig);
			return true;
		},
		read: getContactSettingsPage,
	});
	const set = (patch: Partial<ContactSettings>) =>
		change((now) => ({ ...now, settings: { ...now.settings, ...patch } }));
	const [newSalutation, setNewSalutation] = useState("");
	const [newLanguage, setNewLanguage] = useState("");

	const { moduleRootCrumb } = useContactsModuleSecondaryShellNav();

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

	if (draft === undefined) {
		return (
			<div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto">
				<div className="wizards-late w-full max-w-5xl space-y-6 p-page text-muted-foreground text-sm">
					{query.error instanceof Error ? query.error.message : t("loading")}
				</div>
			</div>
		);
	}

	const { settings, roleMenuConfig } = draft;
	const previewId = `${settings.id_prefix.replace("{year}", String(new Date().getFullYear()))}${settings.id_offset}${settings.id_postfix}`;

	return (
		<div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto">
			<div className="w-full max-w-5xl space-y-6 p-page">
				<div>
					<h1 className="font-semibold text-xl">{t("settingsTitle")}</h1>
					<p className="text-muted-foreground text-sm">{t("settingsDescription")}</p>
				</div>

				<IdFormatSection
					idOffset={settings.id_offset}
					idPostfix={settings.id_postfix}
					idPrefix={settings.id_prefix}
					onIdOffsetChange={(v) => set({ id_offset: v })}
					onIdPostfixChange={(v) => set({ id_postfix: v })}
					onIdPrefixChange={(v) => set({ id_prefix: v })}
					previewId={previewId}
				/>

				<RoleCategoriesSection
					config={roleMenuConfig}
					onConfigChange={(next) => change((now) => ({ ...now, roleMenuConfig: next }))}
				/>

				<ContactLanguagesSection
					defaultLanguage={settings.default_language}
					languages={settings.languages}
					newLanguage={newLanguage}
					newSalutation={newSalutation}
					onDefaultLanguageChange={(v) => set({ default_language: v })}
					onLanguagesChange={(v) => set({ languages: v })}
					onNewLanguageChange={setNewLanguage}
					onNewSalutationChange={setNewSalutation}
					onSalutationsChange={(v) => set({ salutations: v })}
					salutations={settings.salutations}
				/>
			</div>
		</div>
	);
}
