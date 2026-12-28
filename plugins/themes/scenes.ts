// The moving scenes. Each draws one moment of itself from the time, a seed and a palette, and keeps nothing between two
// moments, so it can stand still, start anywhere and be drawn small. It paints with nothing but the palette's colors,
// more or less opaque: the page over it relies on that to stay readable (`glass.ts`).

import type { Palette } from "./glass.ts";
import { alpha } from "./tokens.ts";

type Pen = CanvasRenderingContext2D;

export type Moment = {
	readonly width: number;
	readonly height: number;
	/** In seconds, already faster or slower as asked. */
	readonly time: number;
	/** 0 to 1. */
	readonly density: number;
	readonly seed: number;
	readonly palette: Palette;
};

type Scene = {
	/** How often a second it is drawn. */
	readonly rate: number;
	/** The share of the window's pixels it is drawn in: a soft scene needs few. */
	readonly detail: number;
	/** The time a still picture of it shows. */
	readonly still: number;
	readonly draw: (pen: Pen, moment: Moment) => void;
};

const TURN = Math.PI * 2;

/** Always the same number, 0 to 1, for the same three. */
function random(seed: number, one: number, other = 0): number {
	let mix = Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(one + 1, 0x85ebca6b) ^ Math.imul(other + 1, 0xc2b2ae35);
	mix = Math.imul(mix ^ (mix >>> 15), 0x2c1b3c6d);
	mix = Math.imul(mix ^ (mix >>> 12), 0x297a2d39);
	return ((mix ^ (mix >>> 15)) >>> 0) / 0x1_0000_0000;
}

/** Smooth hills and valleys, -1 to 1, from a few waves. */
const relief = (seed: number, x: number, y: number, time: number): number =>
	(Math.sin(x * 1.3 + seed + time) +
		Math.sin(y * 1.7 - time * 0.8 + seed * 2) +
		Math.sin((x + y) * 0.9 + time * 0.5 + seed * 3)) /
	3;

const wrapped = (value: number, size: number) => ((value % size) + size) % size;
const inkOf = (palette: Palette, at: number) => palette.inks[Math.floor(at * 3) as 0 | 1 | 2];

function fill(pen: Pen, { width, height }: Moment, style: string | CanvasGradient): void {
	pen.fillStyle = style;
	pen.fillRect(0, 0, width, height);
}

function disc(pen: Pen, x: number, y: number, radius: number): void {
	pen.beginPath();
	pen.arc(x, y, radius, 0, TURN);
	pen.fill();
}

/** A round spot that fades to nothing. */
function glow(pen: Pen, x: number, y: number, radius: number, color: string, opacity: number): void {
	const gradient = pen.createRadialGradient(x, y, 0, x, y, radius);
	gradient.addColorStop(0, alpha(color, opacity));
	gradient.addColorStop(0.5, alpha(color, opacity * 0.45));
	gradient.addColorStop(1, alpha(color, 0));
	pen.fillStyle = gradient;
	pen.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** Colors that drift through each other. */
function drift(pen: Pen, moment: Moment): void {
	const { width, height, time, density, seed, palette } = moment;
	fill(pen, moment, palette.ground);
	const count = 4 + Math.round(density * 6);
	for (let n = 0; n < count; n++) {
		const pace = 0.05 + random(seed, n, 1) * 0.07;
		const x = width * (0.5 + 0.55 * Math.sin(time * pace + random(seed, n, 2) * TURN));
		const y = height * (0.5 + 0.55 * Math.cos(time * pace * 1.3 + random(seed, n, 3) * TURN));
		glow(
			pen,
			x,
			y,
			Math.max(width, height) * (0.3 + random(seed, n, 4) * 0.25),
			palette.inks[(n % 3) as 0 | 1 | 2],
			0.85,
		);
	}
}

/** Lines that follow a slowly turning current. */
function lines(pen: Pen, moment: Moment): void {
	const { width, height, time, density, seed, palette } = moment;
	fill(pen, moment, palette.ground);
	const count = 40 + Math.round(density * 100);
	const step = 16;
	pen.lineCap = "round";
	for (let n = 0; n < count; n++) {
		let x = random(seed, n, 1) * (width + 200) - 200;
		let y = random(seed, n, 2) * height;
		pen.strokeStyle = alpha(inkOf(palette, random(seed, n, 3)), 0.35 + random(seed, n, 4) * 0.5);
		pen.lineWidth = 1 + random(seed, n, 5) * 1.75;
		pen.beginPath();
		pen.moveTo(x, y);
		for (let at = 0; at < 34; at++) {
			const angle = relief(seed % 97, x / 420, y / 420, time * 0.12) * 2.4;
			x += Math.cos(angle) * step;
			y += Math.sin(angle) * step;
			pen.lineTo(x, y);
		}
		pen.stroke();
	}
}

/** The lines of a map whose hills change. */
function contours(pen: Pen, moment: Moment): void {
	const { width, height, time, density, seed, palette } = moment;
	fill(pen, moment, palette.ground);
	const cell = 14;
	const [across, down] = [Math.ceil(width / cell), Math.ceil(height / cell)];
	const levels = 7 + density * 14;
	const land: number[] = [];
	for (let y = 0; y <= down; y++)
		for (let x = 0; x <= across; x++) {
			const [east, south] = [(x * cell) / 260, (y * cell) / 260];
			const hills = relief(seed % 97, east, south, time * 0.06);
			land.push((hills + 0.45 * relief((seed + 31) % 97, south * 2.1, east * 1.9, time * 0.09)) * levels * 0.5);
		}
	/** From, to: four numbers a line, by its color. */
	const drawn: readonly number[][] = [[], [], []];
	for (let y = 0; y < down; y++)
		for (let x = 0; x < across; x++) {
			const at = y * (across + 1) + x;
			const corners = [land[at]!, land[at + 1]!, land[at + across + 2]!, land[at + across + 1]!];
			const [low, high] = [Math.min(...corners), Math.max(...corners)];
			for (let level = Math.ceil(low); level < high; level++) {
				const to = drawn[wrapped(level, 3)]!;
				for (let side = 0; side < 4; side++) {
					const [from, next] = [corners[side]!, corners[(side + 1) % 4]!];
					if (from < level === next < level) continue;
					const share = (level - from) / (next - from);
					const [over, under] = [
						[share, 0],
						[1, share],
						[1 - share, 1],
						[0, 1 - share],
					][side]!;
					to.push((x + over!) * cell, (y + under!) * cell);
				}
			}
		}
	pen.lineWidth = 1.25;
	for (const [n, ends] of drawn.entries()) {
		pen.strokeStyle = alpha(palette.inks[n as 0 | 1 | 2], 0.8);
		pen.beginPath();
		for (let at = 0; at + 3 < ends.length; at += 4) {
			pen.moveTo(ends[at]!, ends[at + 1]!);
			pen.lineTo(ends[at + 2]!, ends[at + 3]!);
		}
		pen.stroke();
	}
}

/** Stars in three depths, and now and then one that falls. */
function stars(pen: Pen, moment: Moment): void {
	const { width, height, time, density, seed, palette } = moment;
	fill(pen, moment, palette.ground);
	glow(pen, width * random(seed, 1, 9), height * random(seed, 2, 9), width * 0.45, palette.inks[1], 0.4);
	glow(pen, width * random(seed, 3, 9), height * random(seed, 4, 9), width * 0.4, palette.inks[2], 0.35);
	const count = Math.round((width * height * (0.3 + density * 1.4)) / 4200);
	for (let n = 0; n < count; n++) {
		const depth = random(seed, n, 1);
		const x = wrapped(random(seed, n, 2) * width - time * (1.5 + depth * 7), width);
		const twinkle = 0.65 + 0.35 * Math.sin(time * (0.6 + random(seed, n, 4) * 1.4) + n);
		const color = random(seed, n, 5) < 0.6 && palette.isDark ? palette.shine : inkOf(palette, random(seed, n, 6));
		pen.fillStyle = alpha(color, twinkle);
		disc(pen, x, random(seed, n, 3) * height, 1 + depth * depth * 2.4);
	}
	const every = 9;
	const turn = Math.floor(time / every);
	const gone = (time % every) / 0.9;
	if (gone < 1) {
		const x = width * (0.3 + random(seed, turn, 7) * 0.7) - gone * width * 0.3;
		const y = height * random(seed, turn, 8) * 0.5 + gone * width * 0.13;
		const trail = pen.createLinearGradient(x, y, x + 130, y - 56);
		trail.addColorStop(0, alpha(palette.inks[0], 1 - gone));
		trail.addColorStop(1, alpha(palette.inks[0], 0));
		pen.strokeStyle = trail;
		pen.lineWidth = 2;
		pen.beginPath();
		pen.moveTo(x, y);
		pen.lineTo(x + 130, y - 56);
		pen.stroke();
	}
}

/** Waves behind waves. */
function waves(pen: Pen, moment: Moment): void {
	const { width, height, time, density, seed, palette } = moment;
	fill(pen, moment, palette.ground);
	const count = 3 + Math.round(density * 5);
	for (let n = 0; n < count; n++) {
		const base = height * (0.22 + (0.72 * n) / count);
		const swell = height * (0.035 + random(seed, n, 1) * 0.05);
		const length = width * (0.35 + random(seed, n, 2) * 0.5);
		const pace = (0.16 + random(seed, n, 3) * 0.22) * (random(seed, n, 4) < 0.5 ? -1 : 1);
		pen.fillStyle = alpha(palette.inks[(n % 3) as 0 | 1 | 2], 0.42);
		pen.beginPath();
		pen.moveTo(0, height);
		for (let x = 0; x <= width + 12; x += 12) {
			const at = (x / length) * TURN + random(seed, n, 5) * TURN;
			pen.lineTo(x, base + swell * (Math.sin(at + time * pace) + 0.45 * Math.sin(at * 2.1 - time * pace * 1.4)));
		}
		pen.lineTo(width, height);
		pen.fill();
	}
}

/** A grid of squares that light up in passing clouds. */
function pixels(pen: Pen, moment: Moment): void {
	const { width, height, time, density, seed, palette } = moment;
	fill(pen, moment, palette.ground);
	const cell = Math.round(38 - density * 20);
	const size = cell - 3;
	const levels = 5;
	for (let row = 0; row * cell < height; row++)
		for (let column = 0; column * cell < width; column++) {
			const cloud = relief(seed % 97, (column * cell) / 210, (row * cell) / 210, time * 0.35);
			const level = Math.ceil((cloud + random(seed, column, row) * 0.5 - 0.15) * levels);
			if (level <= 0) continue;
			pen.fillStyle = alpha(inkOf(palette, random(seed, row, column)), Math.min(1, level / levels));
			pen.fillRect(column * cell, row * cell, size, size);
		}
}

const LETTERS = "0123456789+-*/<>=abcdefhkmnprstxz";

/** Characters that fall in columns and leave a trail. */
function letters(pen: Pen, moment: Moment): void {
	const { width, height, time, density, seed, palette } = moment;
	fill(pen, moment, palette.ground);
	const size = 16;
	const across = 34 - density * 20;
	const rows = Math.ceil(height / size);
	pen.font = `500 ${size - 1}px "Geist Mono", ui-monospace, monospace`;
	pen.textAlign = "center";
	for (let column = 0; column * across < width; column++) {
		const trail = 7 + Math.floor(random(seed, column, 1) * 13);
		const way = rows + trail;
		const head = Math.floor(wrapped(time * (2.5 + random(seed, column, 2) * 5) + random(seed, column, 3) * way, way));
		const color = inkOf(palette, random(seed, column, 4));
		for (let behind = 0; behind < trail; behind++) {
			const row = head - behind;
			if (row < 0 || row > rows) continue;
			const turn = Math.floor(time * 0.4 + random(seed, column, row) * 9);
			pen.fillStyle = alpha(color, (1 - behind / trail) ** 1.4);
			pen.fillText(
				LETTERS[Math.floor(random(seed + turn, column, row) * LETTERS.length)]!,
				(column + 0.5) * across,
				row * size,
			);
		}
	}
}

/** A sky with glossy bubbles that rise over green hills; stars and a moon in the dark. */
function sky(pen: Pen, moment: Moment): void {
	const { width, height, time, density, seed, palette } = moment;
	const { ground, shine, isDark } = palette;
	const [air, grass, bubble] = palette.inks;
	const heaven = pen.createLinearGradient(0, 0, 0, height);
	heaven.addColorStop(0, isDark ? ground : air);
	heaven.addColorStop(1, isDark ? air : bubble);
	fill(pen, moment, heaven);
	const light = { x: width * 0.78, y: height * 0.2 };
	if (isDark)
		for (let n = 0; n < 90; n++) {
			pen.fillStyle = alpha(shine, 0.5 + 0.4 * Math.sin(time * 0.8 + n));
			disc(pen, random(seed, n, 1) * width, random(seed, n, 2) * height * 0.65, 0.6 + random(seed, n, 3));
		}
	glow(pen, light.x, light.y, height * 0.5, shine, isDark ? 0.45 : 0.95);
	pen.fillStyle = alpha(shine, isDark ? 0.9 : 1);
	disc(pen, light.x, light.y, height * 0.045);
	for (let n = 0; n < 5; n++) {
		const span = width * (0.12 + random(seed, n, 11) * 0.1);
		const x = wrapped(random(seed, n, 12) * width * 1.4 + time * (2 + n), width * 1.4) - width * 0.2;
		const y = height * (0.1 + random(seed, n, 13) * 0.35);
		for (let puff = 0; puff < 4; puff++)
			glow(
				pen,
				x + (puff - 1.5) * span * 0.32,
				y + (puff % 2) * span * 0.08,
				span * 0.34,
				shine,
				isDark ? 0.14 : 0.75,
			);
	}
	swimmer(pen, moment);
	for (let n = 0; n < 3; n++) {
		const top = height * (0.7 + n * 0.09);
		const hill = pen.createLinearGradient(0, top - height * 0.08, 0, height);
		hill.addColorStop(0, alpha(n === 0 ? bubble : grass, 0.55 + n * 0.15));
		hill.addColorStop(1, grass);
		pen.fillStyle = hill;
		pen.beginPath();
		pen.moveTo(0, height);
		for (let x = 0; x <= width + 20; x += 20) {
			const at = (x / width) * TURN;
			const phase = random(seed, n, 14) * TURN;
			pen.lineTo(
				x,
				top - height * (0.05 * Math.sin(at * (0.7 + n * 0.25) + phase) + 0.02 * Math.sin(at * 2.3 + phase)),
			);
		}
		pen.lineTo(width, height);
		pen.fill();
	}
	const count = 6 + Math.round(density * 30);
	for (let n = 0; n < count; n++) {
		const radius = 7 + random(seed, n, 21) ** 2.5 * height * 0.075;
		const way = height + radius * 4;
		const y = height + radius * 2 - wrapped(random(seed, n, 22) * way + time * (9 + random(seed, n, 23) * 16), way);
		const x = random(seed, n, 24) * width + Math.sin(time * 0.5 + n) * 14;
		blow(pen, x, y, radius, palette);
	}
}

/** One bubble: a rim, a light in it and its shine. */
function blow(pen: Pen, x: number, y: number, radius: number, { shine, inks, isDark }: Palette): void {
	const body = pen.createRadialGradient(x - radius * 0.25, y - radius * 0.3, radius * 0.1, x, y, radius);
	body.addColorStop(0, alpha(shine, isDark ? 0.12 : 0.3));
	body.addColorStop(0.72, alpha(inks[2], 0.16));
	body.addColorStop(0.94, alpha(shine, isDark ? 0.45 : 0.75));
	body.addColorStop(1, alpha(inks[0], 0.5));
	pen.fillStyle = body;
	disc(pen, x, y, radius);
	pen.fillStyle = alpha(shine, isDark ? 0.6 : 0.95);
	pen.beginPath();
	pen.ellipse(x - radius * 0.36, y - radius * 0.44, radius * 0.27, radius * 0.15, -0.7, 0, TURN);
	pen.fill();
	pen.fillStyle = alpha(shine, isDark ? 0.3 : 0.6);
	disc(pen, x + radius * 0.4, y + radius * 0.48, radius * 0.08);
}

/** A small whale that crosses the sky once in a while. */
function swimmer(pen: Pen, { width, height, time, seed, palette }: Moment): void {
	const every = 75;
	const way = ((time + 60) % every) / 26;
	if (way >= 1) return;
	const turn = Math.floor((time + 60) / every);
	const size = Math.min(width, height) * 0.075;
	const flap = Math.sin(time * 2.4);
	pen.save();
	pen.translate(
		-size * 2 + way * (width + size * 4),
		height * (0.34 + random(seed, turn, 31) * 0.2) + Math.sin(time * 0.9) * size * 0.35,
	);
	pen.rotate(Math.cos(time * 0.9) * 0.1);
	pen.scale(size, size);
	pen.fillStyle = palette.inks[0];
	pen.strokeStyle = alpha(palette.shine, 0.9);
	pen.lineWidth = 0.05;
	pen.beginPath();
	pen.moveTo(1.15, 0.05);
	pen.bezierCurveTo(1.05, -0.62, 0.1, -0.72, -0.55, -0.2);
	pen.quadraticCurveTo(-0.95, 0.05, -1.25, -0.08 + flap * 0.12);
	pen.quadraticCurveTo(-1.35, -0.42 + flap * 0.2, -1.7, -0.42 + flap * 0.24);
	pen.quadraticCurveTo(-1.62, -0.12 + flap * 0.2, -1.42, 0.02 + flap * 0.14);
	pen.quadraticCurveTo(-1.6, 0.16 + flap * 0.2, -1.62, 0.36 + flap * 0.24);
	pen.quadraticCurveTo(-1.28, 0.34 + flap * 0.16, -1.12, 0.14 + flap * 0.1);
	pen.bezierCurveTo(-0.5, 0.62, 0.95, 0.72, 1.15, 0.05);
	pen.fill();
	pen.stroke();
	pen.fillStyle = alpha(palette.shine, 0.75);
	pen.beginPath();
	pen.moveTo(1.12, 0.12);
	pen.bezierCurveTo(0.85, 0.66, 0, 0.58, -0.45, 0.36);
	pen.quadraticCurveTo(0.4, 0.4, 1.12, 0.12);
	pen.fill();
	pen.fillStyle = palette.shine;
	disc(pen, 0.72, -0.08, 0.07);
	pen.restore();
}

export const SCENES = {
	sky: { rate: 14, detail: 0.7, still: 24, draw: sky },
	drift: { rate: 12, detail: 0.1, still: 20, draw: drift },
	lines: { rate: 10, detail: 1, still: 20, draw: lines },
	contours: { rate: 10, detail: 1, still: 20, draw: contours },
	stars: { rate: 10, detail: 1, still: 20, draw: stars },
	waves: { rate: 12, detail: 0.6, still: 20, draw: waves },
	pixels: { rate: 8, detail: 1, still: 20, draw: pixels },
	letters: { rate: 8, detail: 1, still: 20, draw: letters },
} as const satisfies Readonly<Record<string, Scene>>;

export type SceneName = keyof typeof SCENES;
export const SCENE_NAMES = Object.keys(SCENES) as readonly SceneName[];

/** The time of a scene after `seconds`, at a speed of 0 to 100: 50 is its own, 0 stands still. */
export const timeOf = (scene: SceneName, seconds: number, speed: number): number =>
	SCENES[scene].still + seconds * (speed / 50) ** 1.5;
