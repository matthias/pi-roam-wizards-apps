// What a person makes of the themes themselves: colors, fonts, sizes and backgrounds, and that text stays readable on all.

import assert from "node:assert/strict";
import { it } from "node:test";
import { readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { type BackgroundSettings, backgroundOf, type OwnBackground, SHIPPED } from "../plugins/themes/backgrounds.ts";
import { parseColor } from "../plugins/themes/color.ts";
import { FONT_NAMES, SIZES } from "../plugins/themes/fonts.ts";
import { edgesOf, glassOf, paletteOf, THROUGH } from "../plugins/themes/glass.ts";
import { type OwnColors, ownSheets } from "../plugins/themes/own.ts";
import {
	Background,
	CHOICES,
	FontChoice,
	FontSize,
	Look,
	OFF,
	Own,
	OwnBackgrounds,
	readableBackgrounds,
	ShowThrough,
	Style,
} from "../plugins/themes/preference.ts";
import { SCENE_NAMES, SCENES } from "../plugins/themes/scenes.ts";
import { type Chosen, sheetOf, wholeLook } from "../plugins/themes/sheet.ts";
import { contrast, type Tokens } from "../plugins/themes/tokens.ts";

const DEFAULT: Chosen = {
	look: Look.default,
	own: Own.default,
	style: Style.default,
	font: FontChoice.default,
	size: FontSize.default,
	background: Background.default,
	ownBackgrounds: readableBackgrounds(OwnBackgrounds.default),
	through: ShowThrough.default,
};

const PARTS = ["00", "40", "80", "c0", "ff"];
const COLORS = PARTS.flatMap((r) => PARTS.flatMap((g) => PARTS.map((b) => `#${r}${g}${b}`)));

/** The texts that stand on the page, not on a button. */
const ON_PAGE = /^semantic-color-text-(?!on-primary-fill)/;

function assertReads(what: string, tokens: Tokens, grounds: readonly string[]): void {
	for (const [name, color] of Object.entries(tokens))
		if (ON_PAGE.test(name))
			for (const ground of grounds) {
				const found = contrast(color, ground);
				assert.ok(found >= 4.5, `${what}: ${name} ${color} on ${ground} is ${found.toFixed(2)}`);
			}
}

it("reads a color as people write it", () => {
	const same = { "#c2410c": ["c2410c", " #C2410C ", "rgb(194, 65, 12)", "rgb(194 65 12)", "rgba(194, 65, 12, 1)"] };
	for (const [hex, texts] of Object.entries(same)) for (const text of texts) assert.equal(parseColor(text), hex, text);
	assert.equal(parseColor("#fa0"), "#ffaa00");
	assert.equal(parseColor("hsl(120, 100%, 50%)"), "#00ff00");
	assert.equal(parseColor("hsl(120deg 100% 50%)"), "#00ff00");
	assert.equal(parseColor("oklch(1 0 0)"), "#ffffff");
	assert.equal(parseColor("oklch(0% 0 0)"), "#000000");
	for (const text of ["", "#12", "#12345", "nonsense", "rgb(1, 2)", "rgb(0 0 0 / 50%)", "url(x)", "#c2410c80"])
		assert.equal(parseColor(text), undefined, text);
});

it("keeps text readable in whatever colors a person picks", () => {
	for (const [at, main] of COLORS.entries())
		for (const ground of ["", COLORS[(at * 7 + 31) % COLORS.length]!, COLORS[(at * 3 + 62) % COLORS.length]!])
			for (const text of ["", COLORS[(at * 11 + 5) % COLORS.length]!])
				for (const [scheme, tokens] of ownSheets({ main, ground, text }).entries()) {
					const what = `${main} on "${ground}" with "${text}", ${scheme === 0 ? "light" : "dark"}`;
					const color = (name: string) => tokens[`semantic-color-${name}`]!;
					assertReads(
						what,
						tokens,
						["canvas", "surface", "fill-secondary"].map((one) => color(`background-${one}`)),
					);
					for (const state of ["", "-hover", "-active"])
						assert.ok(
							contrast(color("text-on-primary-fill"), color(`background-fill-primary${state}`)) >= 4.5,
							`${what}: the button${state}`,
						);
				}
});

it("keeps text readable over the brightest and the darkest of every background", () => {
	const loud: BackgroundSettings = { ...SHIPPED.lines, colors: ["#ffff00", "#0000ff", "#ff0000"], strength: 100 };
	const owns: readonly OwnColors[] = [
		Own.default,
		{ main: "#00c080", ground: "#808080", text: "" },
		{ main: "#ffee00", ground: "#ff0040", text: "#404040" },
	];
	const looks = CHOICES.flatMap((look) => (look === "own" ? owns : [Own.default]).map((own) => ({ look, own })));
	for (const { look, own } of looks)
		for (const isDark of [false, true]) {
			const tokens = wholeLook(look, own, isDark);
			for (const settings of [...Object.values(SHIPPED), loud])
				for (const through of THROUGH) {
					const glass = glassOf(tokens, paletteOf(settings, tokens), through);
					const what = `${look} ${own.ground}, ${isDark ? "dark" : "light"}, ${settings.scene}, ${through}`;
					assertReads(what, { ...tokens, ...glass.tokens }, glass.grounds);
				}
		}
});

it("sets every text color it changes for the light and for the dark", () => {
	const names = (block: string) => [...block.matchAll(/--(semantic-color-[\w-]+):/g)].map(([, name]) => name).sort();
	for (const look of CHOICES)
		for (const background of SCENE_NAMES)
			for (const through of THROUGH) {
				const css = sheetOf({ ...DEFAULT, look, background, through });
				const blocks = css.split("}").filter((block) => block.includes("--wizards-glass:"));
				assert.ok(blocks.length >= 2);
				for (const block of blocks)
					assert.deepEqual(names(block), names(blocks[0]!), `${look}, ${background}, ${through}`);
			}
});

const channels = (color: string) => [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));

/** Notes every color a scene paints with. */
function recorder() {
	const colors = new Set<string>();
	const note = (value: unknown) => {
		if (typeof value === "string") colors.add(value);
	};
	const gradient = { addColorStop: (_at: number, color: string) => note(color) };
	const pen = new Proxy({} as Record<string, unknown>, {
		get: (held, name: string) =>
			name.startsWith("create") ? () => gradient : name in held ? held[name] : () => undefined,
		set: (held, name: string, value) => {
			if (name === "fillStyle" || name === "strokeStyle") note(value);
			held[name] = value;
			return true;
		},
	});
	return { colors, pen: pen as unknown as CanvasRenderingContext2D };
}

it("paints every background with nothing but its palette, which is what the page counts on", () => {
	for (const isDark of [false, true]) {
		const tokens = wholeLook("pi", Own.default, isDark);
		for (const scene of SCENE_NAMES) {
			const palette = paletteOf(SHIPPED[scene], tokens);
			const all = [palette.ground, ...palette.inks, palette.shine, palette.warm, palette.deep].map(channels);
			const isMix = (color: string) =>
				channels(color).every(
					(part, at) =>
						part >= Math.min(...all.map((one) => one[at]!)) && part <= Math.max(...all.map((one) => one[at]!)),
				);
			const { colors, pen } = recorder();
			for (const time of [0, 20, 75])
				SCENES[scene].draw(pen, { width: 1200, height: 800, time, density: 0.5, seed: 7, palette });
			assert.ok(colors.size > 0, `${scene} paints`);
			for (const color of colors) assert.ok(isMix(color), `${scene} paints ${color}`);
			const light = (color: string) => contrast(color.slice(0, 7), "#000000");
			const edges = edgesOf(palette).map(light);
			for (const color of colors) {
				assert.ok(light(color) >= Math.min(...edges) - 0.01, `${scene}: ${color} is darker than counted on`);
				assert.ok(light(color) <= Math.max(...edges) + 0.01, `${scene}: ${color} is brighter than counted on`);
			}
		}
	}
});

it("changes nothing until a person chooses something", () => {
	assert.equal(sheetOf(DEFAULT), "");
	assert.equal(backgroundOf(Background.default, []), undefined);
	assert.equal(Background.default, OFF);
	for (const size of SIZES) assert.equal(sheetOf({ ...DEFAULT, size }) === "", size === 100, `${size} %`);
	for (const font of FONT_NAMES) assert.equal(sheetOf({ ...DEFAULT, font }) === "", font === "style", font);
});

it("keeps what people had chosen before", () => {
	for (const value of ["pi", "cobalt", "violet", "berry", "petrol", "brick", "forest", "ocean"])
		assert.equal(readPreferenceValue(Look, { version: 1, value }), value);
	for (const value of ["pi", "rounded"]) assert.equal(readPreferenceValue(Style, { version: 1, value }), value);
});

it("keeps a background as plain settings, and none that is broken", () => {
	const mine: OwnBackground = { ...SHIPPED.waves, id: "one", name: "Mine", colors: ["#102030", "#405060", "#708090"] };
	const read = (value: unknown) =>
		readableBackgrounds(readPreferenceValue(OwnBackgrounds, { version: 1, value: value as never }));
	for (const scene of SCENE_NAMES) assert.deepEqual(read([{ ...mine, scene }]), [{ ...mine, scene }], scene);
	assert.deepEqual(read([mine]), [mine]);
	assert.equal(backgroundOf("one", [mine]), mine);
	assert.equal(backgroundOf("gone", [mine]), undefined, "off, once it is deleted");
	for (const broken of [{ scene: "toString" }, { colors: ["red"] }, { speed: 1e9 }, { name: "x".repeat(400) }])
		assert.deepEqual(
			read([{ ...mine, ...broken }, mine]),
			[mine],
			`${JSON.stringify(broken)} takes no other with it`,
		);
});
