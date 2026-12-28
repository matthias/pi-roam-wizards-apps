// The play mode: "p" and "i" typed quickly start it, Escape ends it. The page below goes on as always; nothing in it is
// changed, and nothing is left when it ends.

import type { Palette } from "../glass.ts";
import type { SceneName } from "../scenes.ts";
import { arcade } from "./arcade.ts";
import { fishing } from "./fishing.ts";
import { letters } from "./letters.ts";
import { race } from "./race.ts";
import { snow } from "./snow.ts";
import type { Play, Pointer } from "./stage.ts";

/** Milliseconds from the first letter to the second. */
const QUICK = 400;
/** It ends when the mouse has rested this long. */
const REST = 4 * 60_000;
const MOST_PIXELS = 3_000_000;
const STILL = "(prefers-reduced-motion: reduce)";
const MOUSE = "(hover: hover) and (pointer: fine)";
const WRITES = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], .xterm';
const OPEN = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], dialog[open]';
/** Where a letter chooses something. */
const CHOOSES = ["combobox", "listbox", "option", "menu", "menubar", "menuitem", "grid", "treegrid", "tree"]
	.map((role) => `[role^="${role}"]`)
	.join();
const PRESSED = 'button, a, input, textarea, select, [role="button"], [role="option"], tr, li, article, label';

const PLAYS: Partial<Record<SceneName, () => Play>> = {
	arcade,
	road: race,
	reef: fishing,
	mountains: snow,
	letters,
};

/** Each background has a game of its own, or none. */
export const hasGame = (scene: SceneName | undefined): scene is SceneName => scene !== undefined && scene in PLAYS;

const isWriting = (event: Event) => {
	const [on] = event.composedPath();
	return on instanceof Element && (on.closest(WRITES) !== null || (on as HTMLElement).isContentEditable);
};
const isChoosing = ([on]: readonly EventTarget[]) => on instanceof Element && on.closest(CHOOSES) !== null;
const isOverlayOpen = () => [...document.querySelectorAll(OPEN)].some((one) => one.checkVisibility());

/** Calls `asked` each time someone types "pi" quickly, outside of anything one writes or chooses in. */
export function whenAsked(asked: () => void): () => void {
	let first = Number.NEGATIVE_INFINITY;
	const listen = (event: KeyboardEvent) => {
		const isPlain = !(event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.isComposing);
		const letter = isPlain && !event.repeat && !isWriting(event) ? event.key.toLowerCase() : "";
		const isFree = () => !(isChoosing(event.composedPath()) || isOverlayOpen());
		if (letter === "i" && event.timeStamp - first <= QUICK && isFree()) asked();
		first = letter === "p" && isFree() ? event.timeStamp : Number.NEGATIVE_INFINITY;
	};
	window.addEventListener("keydown", listen, true);
	return () => window.removeEventListener("keydown", listen, true);
}

export const mayPlay = () => !window.matchMedia(STILL).matches && window.matchMedia(MOUSE).matches;

/** Plays until the returned function is called; `ended` is called when it wants to end. */
export function play(scene: SceneName, palette: Palette, ended: () => void): () => void {
	const game = PLAYS[scene]!();
	const layer = document.createElement("canvas");
	layer.setAttribute("aria-hidden", "true");
	layer.dataset.wizardsPlay = scene;
	Object.assign(layer.style, {
		position: "fixed",
		insetBlockStart: "0",
		insetInlineStart: "0",
		zIndex: "2147483000",
		pointerEvents: "none",
		transition: "opacity 200ms",
		imageRendering: game.pixel === undefined ? "auto" : "pixelated",
	});
	const pen = layer.getContext("2d")!;
	const stage = { width: 0, height: 0, palette };
	const fit = () => {
		stage.width = window.innerWidth;
		stage.height = window.innerHeight;
		const pixel = typeof game.pixel === "function" ? game.pixel(stage.height) : game.pixel;
		const scale = pixel
			? 1 / pixel
			: Math.min(window.devicePixelRatio, 2, Math.sqrt(MOST_PIXELS / (stage.width * stage.height)));
		layer.width = Math.ceil(stage.width * scale);
		layer.height = Math.ceil(stage.height * scale);
		layer.style.width = `${layer.width / scale}px`;
		layer.style.height = `${layer.height / scale}px`;
		pen.setTransform(scale, 0, 0, scale, 0, 0);
	};
	fit();
	document.body.append(layer);

	let frame: number | undefined;
	let last: number | undefined;
	let moved = performance.now();
	let from: (Pointer & { readonly at: number }) | undefined;
	const draw = (now: number) => {
		if (now - moved > REST) return ended();
		frame = requestAnimationFrame(draw);
		// A faster screen gets no more than 60 pictures a second.
		if (last !== undefined && now - last < 12) return;
		game.step(Math.min(0.05, last === undefined ? 0 : (now - last) / 1000), stage);
		last = now;
		pen.clearRect(0, 0, stage.width, stage.height);
		game.draw(pen, stage);
	};
	const follow = () => {
		if (frame !== undefined) cancelAnimationFrame(frame);
		frame = last = undefined;
		if (!document.hidden) frame = requestAnimationFrame(draw);
	};
	follow();

	const over = new AbortController();
	const always = { signal: over.signal, capture: true, passive: true } as const;
	window.addEventListener(
		"pointermove",
		({ clientX: x, clientY: y, pointerType, timeStamp }) => {
			if (pointerType !== "mouse") return;
			moved = performance.now();
			const way = from === undefined ? 0 : Math.hypot(x - from.x, y - from.y);
			const to = {
				x,
				y,
				speed: from === undefined ? 0 : (way / Math.max(4, timeStamp - from.at)) * 1000,
				at: timeStamp,
			};
			game.move?.(to, from ?? to);
			from = to;
		},
		always,
	);
	window.addEventListener(
		"pointerdown",
		({ clientX, clientY, pointerType, button, target }) => {
			if (pointerType !== "mouse" || button !== 0 || !(target instanceof Element)) return;
			moved = performance.now();
			game.press?.(clientX, clientY, (target.closest(PRESSED) ?? target).getBoundingClientRect());
		},
		always,
	);
	let typed: number | undefined;
	window.addEventListener(
		"keydown",
		(event) => {
			if (event.key === "Escape") {
				// Whatever is open closes first.
				if (event.isComposing || isOverlayOpen()) return;
				event.preventDefault();
				event.stopImmediatePropagation();
				ended();
			} else if (isWriting(event)) {
				// Out of the way of what one writes.
				layer.style.opacity = "0.25";
				window.clearTimeout(typed);
				typed = window.setTimeout(() => {
					layer.style.opacity = "";
				}, 1200);
			}
		},
		{ signal: over.signal, capture: true },
	);
	window.addEventListener("resize", fit, always);
	document.addEventListener("visibilitychange", follow, always);
	window.matchMedia(STILL).addEventListener("change", ended, always);
	return () => {
		over.abort();
		window.clearTimeout(typed);
		if (frame !== undefined) cancelAnimationFrame(frame);
		game.end?.();
		layer.remove();
	};
}
