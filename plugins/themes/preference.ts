// Which theme a person picked, and how a page shows it: the head script makes one style sheet of all themes, and the
// theme's name on `<html>` picks from it.

import { oneOf } from "@earendil-works/pi-roam/v1";
import { themesPlugin } from "./plugin.ts";
import { THEMES, type ThemeName } from "./themes.ts";

/** `pi`: Pi Roam's own colors. */
export type Choice = "pi" | ThemeName;

export const CHOICES: readonly Choice[] = ["pi", ...(Object.keys(THEMES) as ThemeName[])];

export const Look = themesPlugin.preference<Choice>("look", {
	version: 1,
	schema: oneOf("pi", "cobalt", "violet", "berry", "petrol", "brick", "forest", "ocean"),
	default: "pi",
});

/** `pi` as Pi Roam comes; `rounded`: the typefaces and round buttons of the wizards apps, the page set into the frame. */
export type StyleChoice = "pi" | "rounded";

export const STYLES: readonly StyleChoice[] = ["rounded", "pi"];

export const Style = themesPlugin.preference<StyleChoice>("style", {
	version: 1,
	schema: oneOf("pi", "rounded"),
	default: "rounded",
});

export const REMEMBERED_STYLE = themesPlugin.id("remembered-style");

export const STYLE_ATTRIBUTE = "data-wizards-style";

/** Where the browser keeps the theme it saw last, for the next page's first frame. */
export const REMEMBERED = themesPlugin.id("remembered-look");

export const ATTRIBUTE = "data-wizards-theme";

/** On `<html>` while the page stands on a theme's colored ground, `deep` for the dark of it. */
export const GROUND = "data-wizards-ground";

/** Pi Roam's own preference for light and dark, in the order it is offered. */
export const SCHEMES = ["system", "light", "dark"] as const;

/** Where Pi Roam keeps the light, dark or system the person asked for (its `chrome` plugin's `remembered-theme.ts`). */
export const PI_SCHEME = "pi.chrome.remembered-theme";
