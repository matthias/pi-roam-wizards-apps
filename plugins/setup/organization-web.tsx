// The page and the place of an organization, and the way to them in the sidebar.

import { collect, mayMake, PI_WORKSPACE, Translations } from "@earendil-works/pi-roam/v1";
import { appView, HomeIcon, useMessages, useWorkspace, workspacePage } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { RailRow } from "../../kit/start-web.tsx";
import { organizationMessages as messages, OrganizationApp, OrganizationPlace } from "./contract.ts";
import { OrganizationAppView } from "./organization-app.tsx";
import { setupPlugin } from "./plugin.ts";

const CHILDREN = ["info", "children", "makes"] as const;

/** The way to setting the first organization up, until there is one. */
function RailStart() {
	const { t } = useMessages(messages);
	const pi = useWorkspace(PI_WORKSPACE, CHILDREN);
	if (pi.kind !== "ready") return null;
	const { info, children, makes } = pi.held.data;
	if (!mayMake(makes, OrganizationPlace) || children.rows.some(({ kind }) => kind === OrganizationPlace.name))
		return null;
	return (
		<RailRow icon={<HomeIcon />} page={OrganizationApp} pi={info.workspace}>
			{t("setUp")}
		</RailRow>
	);
}

export function organizationWeb(self: Parameters<typeof appView>[0]) {
	workspacePage(self, OrganizationPlace, { title: messages.message("organization"), icon: HomeIcon });
	appView(self, {
		id: OrganizationApp,
		title: messages.message("organization"),
		icon: HomeIcon,
		component: OrganizationAppView,
	});
	collect(self, CodingRailSections, [
		{ slot: "body", part: setupPlugin.id("organization"), order: 60, component: RailStart },
	]);
	collect(self, Translations, messages.translations);
}
