// The script in the page's head: every theme's colors, and the theme this browser saw last from the first frame on.

import { FRAME_CSS } from "./frame.ts";
import {
	ATTRIBUTE,
	GROUND,
	Look,
	PI_SCHEME,
	REMEMBERED,
	REMEMBERED_STYLE,
	STYLE_ATTRIBUTE,
	STYLES,
	Style,
} from "./preference.ts";
import { SHAPE_CSS } from "./shape.ts";
import { THEMES, type Theme } from "./themes.ts";
import { isDark, sheetsOf } from "./tokens.ts";

const themes = Object.entries(THEMES).map(([name, theme]: [string, Theme]) => {
	const sheets = sheetsOf(theme);
	return theme.ground === undefined
		? { name, sheets }
		: { name, sheets, scheme: isDark(theme.ground.background) ? "dark" : "light" };
});
const names = Object.keys(themes[0]!.sheets[0]!);
const values = Object.fromEntries(themes.map(({ name, sheets }) => [name, sheets.map(Object.values)]));
const grounds = Object.fromEntries(
	themes.flatMap(({ name, scheme }) => (scheme === undefined ? [] : [[name, scheme]])),
);

/**
 * Adopted after the page's own styles, so it wins over Pi Roam's tokens; the page's rules allow no `<style>`. A theme
 * with a ground shows it as the light and a deeper tone of it as the dark; the page then takes the scheme the shown one
 * needs, so whatever Pi Roam draws in its own dark or light colors fits it.
 */
export const HEAD_SCRIPT = `(() => {
	const root = document.documentElement;
	const names = ${JSON.stringify(names)};
	const themes = ${JSON.stringify(values)};
	const grounds = ${JSON.stringify(grounds)};
	const block = (values) => "{" + values.map((value, at) => "--" + names[at] + ":" + value).join(";") + "}";
	let css = "";
	for (const [name, [light, dark]] of Object.entries(themes)) {
		const here = ':root[${ATTRIBUTE}="' + name + '"]';
		css += here + block(light);
		if (Object.hasOwn(grounds, name)) {
			css += here + '[${GROUND}="deep"]' + block(dark);
			continue;
		}
		css += "@media (prefers-color-scheme: dark){" + here + ':not([data-color-scheme="light"])' + block(dark) + "}";
		css += here + '[data-color-scheme="dark"]' + block(dark);
	}
	css += ${JSON.stringify(`${SHAPE_CSS}\n${FRAME_CSS}`)};
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(css);
	document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
	const kept = (key) => {
		try {
			return localStorage.getItem(key);
		} catch {
			// No storage here: the theme shows once the person's preference is read.
			return null;
		}
	};
	const night = matchMedia("(prefers-color-scheme: dark)");
	const follow = () => {
		const asked = kept(${JSON.stringify(PI_SCHEME)});
		const chosen = asked === "light" || asked === "dark" ? asked : undefined;
		const ground = grounds[root.getAttribute("${ATTRIBUTE}")];
		if (ground === undefined && !root.hasAttribute("${GROUND}")) return;
		const isDeep = (chosen ?? (night.matches ? "dark" : "light")) === "dark";
		if (ground === undefined) root.removeAttribute("${GROUND}");
		else root.setAttribute("${GROUND}", isDeep ? "deep" : "");
		const shown = ground === undefined ? chosen : isDeep ? "dark" : ground;
		if (root.dataset.colorScheme === shown) return;
		if (shown === undefined) delete root.dataset.colorScheme;
		else root.dataset.colorScheme = shown;
	};
	const look = kept(${JSON.stringify(REMEMBERED)}) ?? ${JSON.stringify(Look.default)};
	if (Object.hasOwn(themes, look)) root.setAttribute(${JSON.stringify(ATTRIBUTE)}, look);
	const style = kept(${JSON.stringify(REMEMBERED_STYLE)}) ?? ${JSON.stringify(Style.default)};
	if (style !== "pi" && ${JSON.stringify(STYLES)}.includes(style)) root.setAttribute("${STYLE_ATTRIBUTE}", style);
	follow();
	night.addEventListener("change", follow);
	new MutationObserver(follow).observe(root, { attributeFilter: ["data-color-scheme", "${ATTRIBUTE}"] });
})();`;
