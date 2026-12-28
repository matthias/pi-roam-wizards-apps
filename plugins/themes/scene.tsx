// A moving background on the page: behind all of it, or as a picture in the settings.

import { createPortal } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef } from "react";
import type { BackgroundSettings } from "./backgrounds.ts";
import { NO_CHOICE, spotFor, timeFor } from "./city/spot.ts";
import type { Palette } from "./glass.ts";
import type { Scene } from "./scenes/kit.ts";
import { SCENES, timeOf } from "./scenes.ts";

/** Pixels a scene is drawn in at most: a larger window shows them larger. */
const MOST_PIXELS = 1_800_000;
/** How often a still picture of a place follows the clock, in milliseconds. */
const CLOCK = 60_000;
const STILL = "(prefers-reduced-motion: reduce)";

export type Shown = { readonly settings: BackgroundSettings; readonly palette: Palette };

/** Behind the page: below everything in it, and in nobody's way. */
export function PageScene({ isPlayed, ...shown }: Shown & { readonly isPlayed: boolean }) {
	return createPortal(
		<SceneCanvas
			{...shown}
			data-wizards-scene={shown.settings.scene}
			isMoving
			isPlayed={isPlayed}
			style={{
				position: "fixed",
				inset: 0,
				zIndex: -1,
				inlineSize: "100%",
				blockSize: "100%",
				pointerEvents: "none",
			}}
		/>,
		document.body,
	);
}

/** `across`: how wide the scene is taken to be in a small picture, so its parts are small too. */
export function SceneCanvas({
	settings,
	palette,
	isMoving,
	across,
	isPlayed = false,
	...rest
}: Shown & {
	readonly isMoving: boolean;
	readonly across?: number;
	readonly isPlayed?: boolean;
} & React.ComponentProps<"canvas">) {
	const canvas = useRef<HTMLCanvasElement>(null);
	/** Seconds it has moved: goes on through a change of its settings. */
	const moved = useRef(0);
	useEffect(() => {
		const at = canvas.current;
		const pen = at?.getContext("2d", { alpha: false });
		if (!at || !pen) return;
		const scene: Scene = SCENES[settings.scene];
		const rate = (isPlayed && scene.played) || scene.rate;
		const isStill = window.matchMedia(STILL);
		const place = settings.city ?? NO_CHOICE;
		const spot = settings.scene === "city" ? spotFor(place) : undefined;
		let asked: number | undefined;
		/** A part has become finer: a picture that stands still has to be drawn once more. */
		const askAgain = () => {
			asked ??= requestAnimationFrame(() => {
				asked = undefined;
				if (timer === undefined && frame === undefined) draw();
			});
		};
		let timer: number | undefined;
		let frame: number | undefined;
		const draw = () => {
			const { clientWidth, clientHeight } = at;
			if (clientWidth === 0 || clientHeight === 0) return;
			const width = across ?? clientWidth;
			const height = (width / clientWidth) * clientHeight;
			const sharp = across === undefined ? scene.detail : (clientWidth / across) * window.devicePixelRatio;
			const scale = Math.min(sharp, Math.sqrt(MOST_PIXELS / (width * height)));
			const [pixelsAcross, pixelsDown] = [Math.ceil(width * scale), Math.ceil(height * scale)];
			if (at.width !== pixelsAcross || at.height !== pixelsDown) {
				at.width = pixelsAcross;
				at.height = pixelsDown;
			}
			pen.setTransform(pixelsAcross / width, 0, 0, pixelsDown / height, 0, 0);
			const time = timeOf(settings.scene, isStill.matches ? 0 : moved.current, settings.speed);
			scene.draw(pen, {
				width,
				height,
				time,
				density: settings.density / 100,
				seed: settings.seed,
				palette,
				isPlayed,
				again: askAgain,
				...(spot && { spot, now: timeFor(place, spot, Date.now()) }),
			});
		};
		let last: number | undefined;
		let clock: number | undefined;
		const stop = () => {
			window.clearTimeout(timer);
			window.clearInterval(clock);
			if (frame !== undefined) cancelAnimationFrame(frame);
			timer = frame = last = undefined;
		};
		const next = () => {
			frame = requestAnimationFrame((now) => {
				moved.current += last === undefined ? 0 : (now - last) / 1000;
				last = now;
				draw();
				timer = window.setTimeout(next, 1000 / rate - 8);
			});
		};
		/** Moves only where someone sees it and wants it to. */
		const follow = () => {
			stop();
			draw();
			if (!isMoving || document.hidden) return;
			if ((settings.speed > 0 || isPlayed) && !isStill.matches) next();
			else if (spot) clock = window.setInterval(draw, CLOCK);
		};
		follow();
		const size = new ResizeObserver(draw);
		size.observe(at);
		isStill.addEventListener("change", follow);
		document.addEventListener("visibilitychange", follow);
		return () => {
			stop();
			if (asked !== undefined) cancelAnimationFrame(asked);
			size.disconnect();
			isStill.removeEventListener("change", follow);
			document.removeEventListener("visibilitychange", follow);
		};
	}, [settings, palette, isMoving, across, isPlayed]);
	return <canvas {...rest} ref={canvas} />;
}
