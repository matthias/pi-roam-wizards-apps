// Pi Roam's color tokens for a theme. They are written out as finished colors: some of Pi Roam's drawing reads a token
// as text and paints with it.

import type { Colors, Theme } from "./themes.ts";

type Oklab = readonly [lightness: number, a: number, b: number];
type Rgb = readonly [number, number, number];

const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const encoded = (value: number) => {
	const inside = Math.min(1, Math.max(0, value));
	return inside <= 0.0031308 ? inside * 12.92 : 1.055 * inside ** (1 / 2.4) - 0.055;
};

function rgbOf(hex: string): Rgb {
	const at = (from: number) => linear(Number.parseInt(hex.slice(from, from + 2), 16) / 255);
	return [at(1), at(3), at(5)];
}

function oklabOf(hex: string): Oklab {
	const [r, g, b] = rgbOf(hex);
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	];
}

function hexOf([lightness, a, b]: Oklab): string {
	const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const rgb = [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	];
	return `#${rgb
		.map((value) =>
			Math.round(encoded(value) * 255)
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;
}

/** The WCAG contrast of two colors, 1 to 21. */
export function contrast(one: string, other: string): number {
	const luminance = (hex: string) => {
		const [r, g, b] = rgbOf(hex);
		return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
	};
	const [a, b] = [luminance(one), luminance(other)];
	return Math.max(a, b) / Math.min(a, b);
}

/** `share` of the way from one color to the other. */
function mixed(from: string, to: string, share: number): string {
	const [a, b] = [oklabOf(from), oklabOf(to)];
	const at = (index: 0 | 1 | 2) => a[index] + (b[index] - a[index]) * share;
	return hexOf([at(0), at(1), at(2)]);
}

const lit = (color: string, by: number): string => {
	const [lightness, a, b] = oklabOf(color);
	return hexOf([Math.min(1, Math.max(0, lightness + by)), a, b]);
};

/** `color`, made darker or lighter only as far as it takes to be read on `ground`. */
function readable(color: string, ground: string, least: number): string {
	const step = isDark(ground) ? 0.01 : -0.01;
	let found = color;
	for (let n = 1; contrast(found, ground) < least && n < 100; n++) found = lit(color, step * n);
	return found;
}

const alpha = (color: string, share: number) =>
	`${color}${Math.round(share * 255)
		.toString(16)
		.padStart(2, "0")}`;

const WHITE = "#ffffff";
const BLACK = "#000000";
const INK = "#14140f";
const TEXT = 4.5;
const MARK = 3;

/** Whether a page in this color takes light text. */
export const isDark = (background: string): boolean => contrast(WHITE, background) > contrast(BLACK, background);

/** The dark of a page in a color: the same hue, deeper. A bright ground goes further down and leaves its color to the
 * buttons. */
export function deepOf({ accent, background, text }: Colors): Colors {
	const deeper = (share: number) => {
		const [lightness, a, b] = oklabOf(background);
		return hexOf([lightness * share, a * share, b * share]);
	};
	return isDark(background)
		? { accent, background: deeper(0.74), text }
		: { accent: background, background: deeper(0.38), text: mixed(background, WHITE, 0.85) };
}

/** The tokens' values by name, without `--`. */
export type Tokens = Readonly<Record<string, string>>;

/** The tokens of a page in these colors. `colored`: the ground is a color itself, so what lies on it is a paler
 * one of it, and not touched by the accent. */
export function tokensOf(
	{ accent, background, text }: Colors,
	{ colored = false }: { readonly colored?: boolean } = {},
): Tokens {
	const ground = (share: number) => mixed(background, text, share);
	const tinted = (share: number) =>
		colored ? mixed(background, WHITE, isDark(background) ? share : share * 4) : mixed(background, accent, share);
	const surface = tinted(0.05);
	const secondary = tinted(0.1);
	// White on the buttons, unless their color is a light one.
	const onFill = contrast(WHITE, accent) >= MARK ? WHITE : INK;
	const fill = readable(accent, onFill, TEXT);
	const mark = readable(accent, background, MARK);
	const press = (color: string, by: number) => mixed(color, onFill === WHITE ? BLACK : WHITE, by);
	const link = readable(accent, secondary, TEXT);
	return {
		"wizards-accent": accent,
		// The page: white, unless the ground is a color itself.
		"wizards-page": colored ? background : "initial",
		// Cards: a step from the page. In the dark the apps' own mix.
		"wizards-card": isDark(background) ? "initial" : mixed(background, WHITE, colored ? 0.45 : 0.3),
		"semantic-color-background-canvas": background,
		"semantic-color-background-surface": surface,
		"semantic-color-background-skeleton": ground(0.1),
		"semantic-color-background-activity": alpha(text, 0.04),
		"semantic-color-background-fill-ghost-hover": alpha(accent, 0.1),
		"semantic-color-background-fill-ghost-active": alpha(accent, 0.18),
		"semantic-color-background-fill-ghost-neutral-hover": alpha(text, 0.08),
		"semantic-color-background-fill-ghost-neutral-active": alpha(text, 0.14),
		"semantic-color-background-fill-primary": fill,
		"semantic-color-background-fill-primary-hover": press(fill, 0.08),
		"semantic-color-background-fill-primary-active": press(fill, 0.16),
		"semantic-color-background-fill-secondary": secondary,
		"semantic-color-background-fill-secondary-hover": tinted(0.14),
		"semantic-color-background-fill-secondary-active": tinted(0.2),
		"semantic-color-background-fill-selected": mark,
		"semantic-color-background-fill-selected-hover": press(mark, 0.08),
		"semantic-color-background-fill-selected-active": press(mark, 0.16),
		"semantic-color-border-edge": alpha(text, 0.12),
		"semantic-color-border-secondary": ground(0.14),
		"semantic-color-border-primary": readable(ground(0.45), background, MARK),
		"semantic-color-focus-ring": mark,
		"semantic-color-focus-halo": alpha(accent, 0.4),
		"semantic-color-text-primary": text,
		"semantic-color-text-secondary": readable(ground(0.62), secondary, TEXT),
		"semantic-color-text-on-primary-fill": onFill,
		"semantic-color-text-on-secondary-fill": readable(ground(0.7), secondary, TEXT),
		"semantic-color-text-link": link,
	};
}

/** The tokens of a theme's light and of its dark. */
export const sheetsOf = (theme: Theme): readonly [Tokens, Tokens] =>
	theme.ground === undefined
		? [tokensOf(theme.light), tokensOf(theme.dark)]
		: [tokensOf(theme.ground, { colored: true }), tokensOf(deepOf(theme.ground), { colored: true })];

/** What Pi Roam's own tokens are, light and dark: while a theme is worn, the page can't be asked for them. */
export const PI_TOKENS: readonly [Tokens, Tokens] = [
	{
		"semantic-color-background-canvas": "#fcfcfc",
		"semantic-color-background-surface": "#f9f9f9",
		"semantic-color-background-fill-secondary": "#eeeeee",
		"semantic-color-background-fill-primary": "#2a6581",
		"semantic-color-background-fill-selected": "#3380a4",
		"semantic-color-border-secondary": "#e2e2e2",
		"semantic-color-text-primary": "#111111",
	},
	{
		"semantic-color-background-canvas": "#1b1b1b",
		"semantic-color-background-surface": "#161616",
		"semantic-color-background-fill-secondary": "#2e2e2e",
		"semantic-color-background-fill-primary": "#2a6581",
		"semantic-color-background-fill-selected": "#3380a4",
		"semantic-color-border-secondary": "#464646",
		"semantic-color-text-primary": "#f6f6f6",
	},
];
