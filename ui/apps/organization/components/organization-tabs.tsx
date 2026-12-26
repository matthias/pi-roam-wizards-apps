import { type ReactNode, useMemo } from "react";
import { Editable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { usePageConfig } from "../../../platform/index.tsx";
import { SetupPrompt } from "./setup-prompt.tsx";

const TABS = [
	["overview", "/mdl/organization"],
	["info", "/mdl/organization-profile"],
	["brand", "/mdl/organization-brand"],
	["data", "/mdl/organization-data"],
	["pricing", "/mdl/commercial-settings"],
] as const;
export type OrganizationTab = (typeof TABS)[number][0];

/** A page of the organization, one of its tabs. */
export function OrganizationPage({
	tab,
	status,
	children,
}: {
	readonly tab: OrganizationTab;
	readonly status?: ReactNode;
	readonly children: ReactNode;
}) {
	const { t } = useTranslation("organization");
	usePageConfig({
		breadcrumbs: useMemo(() => [{ label: t("title") }], [t]),
		status,
		tabs: useMemo(
			() => TABS.map(([name, to]) => ({ label: t(`tabs.${name}`), to, current: name === tab })),
			[t, tab],
		),
	});
	return (
		<Editable app="organization">
			<div className="w-full space-y-10 pt-6 pb-16">
				{tab === "overview" || tab === "info" || tab === "brand" ? <SetupPrompt key={tab} tab={tab} /> : null}
				{children}
			</div>
		</Editable>
	);
}
