// The section of a person's settings where they pick their theme, and its hold on every page.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { DrawIcon, pageHold, useHeld } from "@earendil-works/pi-roam/v1/web";
import { preferenceSection, type usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useLayoutEffect } from "react";
import { loadFonts } from "../../ui/platform/fonts.ts";
import { messages } from "./messages.ts";
import { ATTRIBUTE, Look, REMEMBERED, REMEMBERED_STYLE, STYLE_ATTRIBUTE, Style } from "./preference.ts";
import { ThemesSection } from "./settings.tsx";
import { BarMenu, SidebarExtras } from "./sidebar.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	pageHold(self, LookHold);
	preferenceSection(self, {
		name: "wizards-themes",
		title: messages.message("themes"),
		icon: DrawIcon,
		component: ThemesSection,
	});
});

const CURRENT = ["current"] as const;

/** Shows the person's colors and style; until their preferences are read, the page keeps what the head script put there. */
function LookHold() {
	useShown(Look, ATTRIBUTE, REMEMBERED);
	const style = useShown(Style, STYLE_ATTRIBUTE, REMEMBERED_STYLE);
	useLayoutEffect(() => {
		if (style === "rounded" || document.documentElement.hasAttribute(STYLE_ATTRIBUTE)) loadFonts();
	}, [style]);
	return (
		<>
			{style === "rounded" ? <SidebarExtras /> : null}
			<BarMenu />
		</>
	);
}

/** Puts a preference on `<html>`, and keeps it for the next page's first frame. `pi` is Pi Roam as it comes. */
function useShown<Value extends string>(
	preference: Parameters<typeof usePreference<Value>>[0],
	attribute: string,
	remembered: string,
): Value | undefined {
	const hold = useHeld(MyPreferences, { key: preference.name }, CURRENT);
	const value = hold.kind === "ready" ? readPreferenceValue(preference, hold.held.data.current) : undefined;
	useLayoutEffect(() => {
		if (value === undefined) return;
		if (value === "pi") document.documentElement.removeAttribute(attribute);
		else document.documentElement.setAttribute(attribute, value);
		try {
			localStorage.setItem(remembered, value);
		} catch {
			// No storage here: the next page starts as Pi Roam comes.
		}
	}, [value, attribute, remembered]);
	return value;
}
