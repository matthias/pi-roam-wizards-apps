// The page over a moving background: its colors as the background may show them, and how far the page lets it through.
// Everything a scene paints is one of its colors or a mix of them, so what can come to lie behind a text is known, and
// the text is made to read on the brightest and the darkest of it.

import type { BackgroundSettings } from "./backgrounds.ts";
import {
	alpha,
	contrast,
	hexOfOklch,
	isDark,
	lit,
	MARK,
	mixed,
	oklchOf,
	readable,
	SIDE,
	TEXT,
	type Tokens,
	WHITE,
} from "./tokens.ts";

/** What a scene paints with. */
export type Palette = {
	readonly isDark: boolean;
	readonly ground: string;
	readonly inks: readonly [string, string, string];
	/** Highlights. */
	readonly shine: string;
};

export const THROUGH = ["low", "medium", "high"] as const;
export type Through = (typeof THROUGH)[number];
/** How much of what can show through does. */
const SHARES: Readonly<Record<Through, number>> = { low: 0.42, medium: 0.7, high: 1 };
/** The least opaque a page gets, however well its text would read. */
const THINNEST = 0.28;

/** A scene of its own colors in a theme: day in the light, night in the dark. */
const SKY = { light: ["#5fb8f5", "#8ccf5a", "#d9f3ff"], dark: ["#16408a", "#12503f", "#4f86c9"] } as const;

/** Scenes of thin parts, which need more of a color to be seen. */
const FINE: readonly string[] = ["lines", "contours", "stars", "letters"];

/** Light behind a light page and dark behind a dark one, as strong as asked. */
export function paletteOf({ scene, colors, strength }: BackgroundSettings, tokens: Tokens): Palette {
	const ground = tokens["semantic-color-background-canvas"]!;
	const dark = isDark(ground);
	const accent = tokens["wizards-accent"] ?? tokens["semantic-color-background-fill-selected"]!;
	const asked =
		colors.length === 3
			? colors
			: scene === "sky"
				? SKY[dark ? "dark" : "light"]
				: [accent, turned(accent, 45), turned(accent, -60)];
	const fitted = (color: string) => {
		const [lightness, chroma, hue] = oklchOf(color);
		const [least, most] = FINE.includes(scene)
			? dark
				? [0.62, 0.72]
				: [0.6, 0.72]
			: dark
				? [0.3, 0.52]
				: [0.74, 0.9];
		const fit = Math.min(most!, Math.max(lightness, least!));
		return mixed(ground, hexOfOklch(fit, chroma, hue), strength / 100);
	};
	const [one, two, three] = asked.map(fitted);
	return {
		isDark: dark,
		ground,
		inks: [one!, two!, three!],
		shine: dark ? mixed(ground, "#8fa9c9", 0.55 * (strength / 100)) : WHITE,
	};
}

function turned(color: string, by: number): string {
	const [lightness, chroma, hue] = oklchOf(color);
	return hexOfOklch(lightness, chroma, hue + by);
}

const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
const hexOf = (parts: readonly number[]) =>
	`#${parts.map((part) => Math.round(part).toString(16).padStart(2, "0")).join("")}`;

/** `over` laid on `under`, as a page does it. */
export const laid = (over: string, under: string, opacity: number): string => {
	const below = channels(under);
	return hexOf(channels(over).map((part, at) => part * opacity + below[at]! * (1 - opacity)));
};

/** No mix of the palette's colors is darker or brighter than these two. */
export function edgesOf({ ground, inks, shine }: Palette): readonly [darkest: string, brightest: string] {
	const all = [ground, ...inks, shine].map(channels);
	const edge = (pick: (...parts: number[]) => number) =>
		hexOf([0, 1, 2].map((at) => pick(...all.map((one) => one[at]!))));
	return [edge(Math.min), edge(Math.max)];
}

/** The texts that stand on the page itself. */
const TEXTS = /^semantic-color-text-(?!on-(?:primary|inverse)-fill|on-media)/;
/** The marks and outlines there. */
const MARKS = ["semantic-color-border-primary", "semantic-color-focus-ring"];

export type Glass = {
	/** How opaque the page is, 0 to 1. */
	readonly opacity: number;
	/** The page, that of the apps, the frame around it, and a field on it. */
	readonly canvas: string;
	readonly page: string;
	readonly frame: string;
	readonly field: string;
	/** Every ground a text can come to stand on: the page over the darkest and the brightest of the scene. */
	readonly grounds: readonly string[];
	/** The texts and marks that had to change. */
	readonly tokens: Tokens;
};

/** The page of `tokens` as glass over a scene in `palette`. `tokens` has all of Pi Roam's text colors. */
export function glassOf(tokens: Tokens, palette: Palette, through: Through): Glass {
	const canvas = tokens["semantic-color-background-canvas"]!;
	const page = !palette.isDark && !tokens["wizards-page"]?.startsWith("#") ? WHITE : canvas;
	const frame = lit(canvas, SIDE);
	const field = tokens["semantic-color-background-fill-secondary"]!;
	const text = tokens["semantic-color-text-primary"]!;
	const edges = edgesOf(palette);
	const groundsAt = (opacity: number) =>
		[canvas, page, frame].flatMap((pane) =>
			edges.flatMap((edge) => {
				const below = laid(pane, edge, opacity);
				// Itself, under the pointer, and a field on it.
				return [below, laid(text, below, 0.08), laid(field, below, opacity)];
			}),
		);
	let thinnest = THINNEST;
	while (thinnest < 1 && groundsAt(thinnest).some((ground) => contrast(text, ground) < TEXT + 1)) thinnest += 0.02;
	const opacity = 1 - (1 - Math.min(1, thinnest)) * SHARES[through];
	const grounds = groundsAt(opacity);
	const changed = Object.entries(tokens).flatMap(([name, color]) => {
		const least = TEXTS.test(name) ? TEXT : MARKS.includes(name) ? MARK : undefined;
		if (least === undefined) return [];
		const found = readable(color, [canvas, ...grounds], least);
		return found === color ? [] : [[name, found] as const];
	});
	return {
		opacity,
		canvas: alpha(canvas, opacity),
		page: alpha(page, opacity),
		frame: alpha(frame, opacity),
		field: alpha(field, opacity),
		grounds,
		tokens: Object.fromEntries(changed),
	};
}
