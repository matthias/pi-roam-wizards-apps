// What a game of the play mode has to work with. It is drawn on a layer above the page that takes no clicks, and only reads
// from the page where things are.

import type { Palette } from "../glass.ts";
import type { Pen } from "../scenes/kit.ts";

export type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
export type Pointer = {
	readonly x: number;
	readonly y: number;
	/** Pixels a second. */
	readonly speed: number;
};
export type Stage = { readonly width: number; readonly height: number; readonly palette: Palette };

/** One game. All places are in pixels of the window. */
export type Play = {
	/** Drawn in squares of this many pixels; without it as sharp as the screen, up to a limit. */
	readonly pixel?: number | ((height: number) => number);
	move?(to: Pointer, from: Pointer): void;
	/** A click, and the outline of what it is on. */
	press?(x: number, y: number, on: Box): void;
	step(seconds: number, stage: Stage): void;
	draw(pen: Pen, stage: Stage): void;
	end?(): void;
};

export const chance = (from: number, to: number) => from + Math.random() * (to - from);

/** Keeps those of `all` for which `keep` holds, in place. */
export function sift<One>(all: One[], keep: (one: One) => boolean): void {
	let kept = 0;
	for (const one of all) if (keep(one)) all[kept++] = one;
	all.length = kept;
}
