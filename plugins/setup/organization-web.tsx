// The page and the place of an organization, and the way to them in the sidebar.

import { collect, mayMake, PI_WORKSPACE, Pi, Translations } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	appView,
	HomeIcon,
	InputRow,
	type MakeProps,
	Recommended,
	RowList,
	useMakeState,
	useMessages,
	useWorkspace,
	workspacePage,
} from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { useState } from "react";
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

/** Pi's sheet for another organization asks for its name. It gets every app this Pi has. */
function OrganizationMake({ onState }: MakeProps<{ apps?: string[] }>) {
	const { t } = useMessages(messages);
	const [name, setName] = useState("");
	useMakeState(
		onState,
		() =>
			name.trim() === ""
				? { kind: "missing", line: t("nameMissing") }
				: { kind: "ready", input: {}, name: name.trim() },
		[name, t],
	);
	return (
		<RowList>
			<InputRow autoFocus label={t("name")} onChange={setName} value={name} />
		</RowList>
	);
}

export function organizationWeb(self: Parameters<typeof appView>[0]) {
	workspacePage(self, OrganizationPlace, {
		title: messages.message("organization"),
		icon: HomeIcon,
		make: { component: OrganizationMake },
	});
	appView(self, {
		id: OrganizationApp,
		title: messages.message("organization"),
		icon: HomeIcon,
		component: OrganizationAppView,
	});
	// Another organization is made from the menu beside New: the row below goes once there is one.
	self.contribute(Recommended, [{ place: Pi, app: CodingApp, kinds: [OrganizationPlace] }]);
	collect(self, CodingRailSections, [
		{ slot: "body", part: setupPlugin.id("organization"), order: 60, component: RailStart },
	]);
	collect(self, Translations, messages.translations);
}
