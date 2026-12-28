// What a person can choose, and how a page shows it: the head script makes one style sheet of all themes and styles, and
// the names on `<html>` pick from it. What is a person's own (colors, font, size, background) is a second sheet, written
// by the page (`sheet.ts`) and kept for the next page's first frame.

import { arr, int, obj, oneOf, str } from "@earendil-works/pi-roam/v1";
import { LONGEST_NAME, MOST_BACKGROUNDS, MOST_SEED, type OwnBackground } from "./backgrounds.ts";
import { FONT_NAMES, type FontName, type Size } from "./fonts.ts";
import type { Through } from "./glass.ts";
import type { OwnColors } from "./own.ts";
import { themesPlugin } from "./plugin.ts";
import { THEMES, type ThemeName } from "./themes.ts";

/** `pi`: Pi Roam's own colors; `own`: the person's (`Own`). */
export type Choice = "pi" | ThemeName | "own";

export const CHOICES: readonly Choice[] = ["pi", ...(Object.keys(THEMES) as ThemeName[]), "own"];

export const Look = themesPlugin.preference<Choice>("look", {
	version: 1,
	schema: oneOf("pi", "contrast", "cobalt", "violet", "berry", "petrol", "brick", "forest", "ocean", "own"),
	default: "pi",
});

const HEX = "^#[0-9a-f]{6}$";
const MAYBE = "^(#[0-9a-f]{6})?$";

export const Own = themesPlugin.preference<OwnColors>("own-colors", {
	version: 1,
	schema: obj({ main: str({ pattern: HEX }), ground: str({ pattern: MAYBE }), text: str({ pattern: MAYBE }) }),
	default: { main: "#c2410c", ground: "", text: "" },
});

/** `pi` as Pi Roam comes; `rounded`: the typefaces and round buttons of the wizards apps, the page set into the frame;
 * `pixel`: square corners, thick lines, headings in a pixel font and the rest in a fixed-width one. */
export type StyleChoice = "pi" | "rounded" | "pixel";

export const STYLES: readonly StyleChoice[] = ["rounded", "pi", "pixel"];

export const Style = themesPlugin.preference<StyleChoice>("style", {
	version: 1,
	schema: oneOf("pi", "rounded", "pixel"),
	default: "rounded",
});

export const FontChoice = themesPlugin.preference<FontName>("font", {
	version: 1,
	schema: oneOf(...FONT_NAMES),
	default: "style",
});

export const FontSize = themesPlugin.preference<Size>("font-size", {
	version: 1,
	schema: oneOf(80, 90, 100, 110, 125),
	default: 100,
});

export const OFF = "off";

/** Off, a background that comes with the plugin by its name, or a person's own by its id. */
export const Background = themesPlugin.preference<string>("background", {
	version: 1,
	schema: str({ min: 1, max: 64 }),
	default: OFF,
});

const share = int({ min: 0, max: 100 });

export const OwnBackgrounds = themesPlugin.preference<OwnBackground[]>("own-backgrounds", {
	version: 1,
	schema: arr(
		obj({
			id: str({ min: 1, max: 64 }),
			name: str({ min: 1, max: LONGEST_NAME }),
			scene: oneOf("sky", "drift", "lines", "stars", "waves", "pixels", "letters"),
			colors: arr(str({ pattern: HEX }), { max: 3 }),
			speed: share,
			density: share,
			strength: share,
			seed: int({ min: 0, max: MOST_SEED }),
		}),
		{ max: MOST_BACKGROUNDS },
	),
	default: [],
});

/** How much of the background shows through the page. */
export const ShowThrough = themesPlugin.preference<Through>("show-through", {
	version: 1,
	schema: oneOf("low", "medium", "high"),
	default: "medium",
});

export const REMEMBERED_STYLE = themesPlugin.id("remembered-style");

export const STYLE_ATTRIBUTE = "data-wizards-style";

/** Where the browser keeps the theme it saw last, for the next page's first frame. */
export const REMEMBERED = themesPlugin.id("remembered-look");

/** The same for the sheet of what is a person's own. */
export const REMEMBERED_SHEET = themesPlugin.id("remembered-sheet");

export const ATTRIBUTE = "data-wizards-theme";

/** On `<html>` while the page stands on a theme's colored ground, `deep` for the dark of it. */
export const GROUND = "data-wizards-ground";

/** On `<html>` while a person's own colors have a ground: the scheme it needs, `light` or `dark`. */
export const OWN_GROUND = "data-wizards-own-ground";

/** Pi Roam's own preference for light and dark, in the order it is offered. */
export const SCHEMES = ["system", "light", "dark"] as const;

/** Where Pi Roam keeps the light, dark or system the person asked for (its `chrome` plugin's `remembered-theme.ts`). */
export const PI_SCHEME = "pi.chrome.remembered-theme";
