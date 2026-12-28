// The moving backgrounds: what can be set in one, and the ones that come with the plugin. A person's own is the same
// settings under a name.

import type { SceneName } from "./scenes.ts";

export type BackgroundSettings = {
	readonly scene: SceneName;
	/** Three colors; none: those of the theme. */
	readonly colors: string[];
	/** 0 to 100 each. */
	readonly speed: number;
	readonly density: number;
	readonly strength: number;
	/** Another number, another variation. */
	readonly seed: number;
};

export type OwnBackground = BackgroundSettings & { readonly id: string; readonly name: string };

export const MOST_BACKGROUNDS = 24;
export const LONGEST_NAME = 40;

const of = (scene: SceneName, seed: number, more: Partial<BackgroundSettings> = {}): BackgroundSettings => ({
	scene,
	colors: [],
	speed: 50,
	density: 50,
	strength: 60,
	seed,
	...more,
});

/** By the name of its scene. */
export const SHIPPED: Readonly<Record<SceneName, BackgroundSettings>> = {
	sky: of("sky", 7, { strength: 100 }),
	mountains: of("mountains", 8, { strength: 100 }),
	sea: of("sea", 12, { strength: 100 }),
	reef: of("reef", 3, { strength: 100 }),
	road: of("road", 4, { strength: 100 }),
	arcade: of("arcade", 5, { strength: 100 }),
	drift: of("drift", 3, { strength: 80 }),
	lines: of("lines", 11),
	contours: of("contours", 6, { strength: 90 }),
	stars: of("stars", 5, { strength: 80 }),
	waves: of("waves", 2),
	pixels: of("pixels", 9),
	letters: of("letters", 4),
};

/** The settings behind a choice; none when it is off, or was a background that is gone. */
export function backgroundOf(choice: string, own: readonly OwnBackground[]): BackgroundSettings | undefined {
	return Object.hasOwn(SHIPPED, choice) ? SHIPPED[choice as SceneName] : own.find(({ id }) => id === choice);
}

/** Any seed there can be: a whole number a preference keeps as it is. */
export const MOST_SEED = 999_999;
export const newSeed = (): number => Math.floor(Math.random() * (MOST_SEED + 1));
