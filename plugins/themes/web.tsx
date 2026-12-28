// The section of a person's settings where they pick their theme, and its hold on every page.

import { defineFacet, type JsonValue, type Preference, Translations } from "@earendil-works/pi-roam/v1";
import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { DrawIcon, pageHold, useHeld } from "@earendil-works/pi-roam/v1/web";
import { preferenceSection } from "@earendil-works/pi-roam/v1/web/preferences";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { loadFonts } from "../../ui/platform/fonts.ts";
import { offerFonts } from "./font-files.ts";
import { dressPage } from "./head.ts";
import { BarMenu } from "./menu.tsx";
import { messages } from "./messages.ts";
import { gameOf, mayPlay, play, whenAsked } from "./play/play.ts";
import {
	ATTRIBUTE,
	Background,
	FontChoice,
	FontSize,
	Look,
	OWN_GROUND,
	Own,
	OwnBackgrounds,
	REMEMBERED,
	REMEMBERED_SHEET,
	REMEMBERED_STYLE,
	readableBackgrounds,
	SECTION,
	ShowThrough,
	STYLE_ATTRIBUTE,
	Style,
} from "./preference.ts";
import { PageScene } from "./scene.tsx";
import type { SceneName } from "./scenes.ts";
import { useAskedDark } from "./scheme.ts";
import { ThemesSection } from "./settings.tsx";
import { type Chosen, lookOf, PI_SIZE, sceneryOf, sheetOf } from "./sheet.ts";
import { SidebarExtras } from "./sidebar.tsx";

export default defineFacet((_host, self) => {
	dressPage();
	self.contribute(Translations, messages.translations);
	pageHold(self, LookHold);
	preferenceSection(self, {
		name: SECTION,
		title: messages.message("themes"),
		icon: DrawIcon,
		component: ThemesSection,
	});
});

const CURRENT = ["current"] as const;

/** Shows what the person chose; until their preferences are read, the page keeps what the head script put there. */
function LookHold() {
	const chosen = useChosen();
	const isDark = useAskedDark();
	const { look, style, font, size } = chosen ?? {};
	useShown(look, ATTRIBUTE, REMEMBERED);
	useShown(style, STYLE_ATTRIBUTE, REMEMBERED_STYLE);
	useOwnSheet(chosen);
	usePiSize(size !== undefined && size !== 100);
	useLayoutEffect(() => {
		offerFonts();
		if (
			font === "geist" ||
			style === "rounded" ||
			document.documentElement.getAttribute(STYLE_ATTRIBUTE) === "rounded"
		)
			loadFonts();
	}, [style, font]);
	const scenery = useMemo(() => chosen && sceneryOf(chosen), [chosen]);
	const isPlayed = usePlay(chosen, scenery?.settings.scene, isDark);
	return (
		<>
			{scenery ? (
				<PageScene isPlayed={isPlayed} palette={scenery.palettes[isDark ? 1 : 0]} settings={scenery.settings} />
			) : null}
			{style === "rounded" ? <SidebarExtras /> : null}
			{chosen ? <BarMenu /> : null}
		</>
	);
}

/** The play mode, from the moment someone asks for it to the end. In the colors of the background it is played on. */
function usePlay(chosen: Chosen | undefined, scene: SceneName | undefined, isDark: boolean): boolean {
	const [isPlayed, setPlayed] = useState(false);
	useEffect(() => whenAsked(() => setPlayed((was) => !was && mayPlay())), []);
	const game = gameOf(scene);
	const palettes = useMemo(
		() => (isPlayed && chosen ? sceneryOf({ ...chosen, background: game })?.palettes : undefined),
		[isPlayed, chosen, game],
	);
	const palette = palettes?.[isDark ? 1 : 0];
	useEffect(() => (palette ? play(game, palette, () => setPlayed(false)) : undefined), [palette, game]);
	return isPlayed;
}

/** All of it at once; `undefined` until it is read. */
function useChosen(): Chosen | undefined {
	const look = useKnown(Look);
	const own = useKnown(Own);
	const style = useKnown(Style);
	const font = useKnown(FontChoice);
	const size = useKnown(FontSize);
	const background = useKnown(Background);
	const ownBackgrounds = useKnown(OwnBackgrounds);
	const through = useKnown(ShowThrough);
	return useMemo(
		() =>
			look && own && style && font && size && background && ownBackgrounds && through
				? {
						look,
						own,
						style,
						font,
						size,
						background,
						ownBackgrounds: readableBackgrounds(ownBackgrounds),
						through,
					}
				: undefined,
		[look, own, style, font, size, background, ownBackgrounds, through],
	);
}

function useKnown<Value extends JsonValue>(preference: Preference<Value>): Value | undefined {
	const hold = useHeld(MyPreferences, { key: preference.name }, CURRENT);
	const current = hold.kind === "ready" ? hold.held.data.current : undefined;
	return useMemo(
		() => (current === undefined ? undefined : readPreferenceValue(preference, current)),
		[preference, current],
	);
}

function remember(key: string, value: string): void {
	try {
		localStorage.setItem(key, value);
	} catch {
		// No storage here: the next page starts as Pi Roam comes.
	}
}

/** Puts a choice on `<html>`, and keeps it for the next page's first frame. `pi` is Pi Roam as it comes. */
function useShown(value: string | undefined, attribute: string, remembered: string): void {
	useLayoutEffect(() => {
		if (value === undefined) return;
		if (value === "pi") document.documentElement.removeAttribute(attribute);
		else document.documentElement.setAttribute(attribute, value);
		remember(remembered, value);
	}, [value, attribute, remembered]);
}

/** Writes the sheet for what is the person's own. */
function useOwnSheet(chosen: Chosen | undefined): void {
	useLayoutEffect(() => {
		if (chosen === undefined) return;
		const css = sheetOf(chosen);
		const ground = chosen.look === "own" ? lookOf("own", chosen.own).ground : undefined;
		dressPage().replaceSync(css);
		if (ground === undefined) document.documentElement.removeAttribute(OWN_GROUND);
		else document.documentElement.setAttribute(OWN_GROUND, ground);
		remember(REMEMBERED_SHEET, JSON.stringify({ css, ground }));
	}, [chosen]);
}

/** Pi Roam writes its text size (Cmd +) on `<html>`, where a font size chosen here covers it: handed on, both count. */
function usePiSize(isCovered: boolean): void {
	useLayoutEffect(() => {
		const { style } = document.documentElement;
		if (!isCovered) {
			style.removeProperty(PI_SIZE);
			return;
		}
		const follow = () => {
			if (style.getPropertyValue(PI_SIZE) === style.fontSize) return;
			if (style.fontSize === "") style.removeProperty(PI_SIZE);
			else style.setProperty(PI_SIZE, style.fontSize);
		};
		follow();
		const watch = new MutationObserver(follow);
		watch.observe(document.documentElement, { attributeFilter: ["style"] });
		return () => watch.disconnect();
	}, [isCovered]);
}
