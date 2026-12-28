// Snowy mountains: ranges behind each other with haze between them, clouds, a hut with a light on, and snow. At night
// a moon and northern lights.

import { alpha } from "../tokens.ts";
import {
	blend,
	disc,
	downward,
	eased,
	glow,
	type Moment,
	type Pen,
	random,
	shape,
	stamp,
	TURN,
	wrapped,
} from "./kit.ts";

/** One mountain, lit from the left: a white side and a blue one, and rock where it is too steep for snow. */
function mountain(
	pen: Pen,
	{ seed, palette: { shine, inks, deep, isDark } }: Moment,
	n: number,
	{ x, top, base, far }: { x: number; top: number; base: number; far: number },
): void {
	const tall = base - top;
	const wide = tall * (1.15 + random(seed, n, 1) * 0.5);
	const [air, range, haze] = inks;
	const hazy = isDark ? blend(air, range, 0.3) : haze;
	const steps = 15;
	/** Down from the summit, wandering: x at each step, by how far it leans. */
	const edge = (lean: number, rough: number, key: number) =>
		Array.from({ length: steps + 1 }, (_, at) => {
			const down = at / steps;
			const off = (random(seed + n, at, key) - 0.5) * rough * tall * Math.min(1, at / 2);
			return [
				x + lean * wide * down ** 0.92 + off,
				top + tall * (down + (at === 0 ? 0 : (random(seed + n, at, key + 1) - 0.5) * 0.03)),
			];
		});
	const left = edge(-0.95, 0.045, 11);
	const right = edge(0.95, 0.045, 13);
	const ridge = edge(0.16 + random(seed, n, 2) * 0.12, 0.13, 15);
	const lit = isDark ? blend(range, shine, 0.9) : shine;
	const shade = isDark ? blend(air, range, 0.4) : blend(range, haze, 0.28);
	const rock = isDark ? blend(deep, range, 0.3) : blend(deep, range, 0.45);
	const faded = (color: string) => blend(color, hazy, far);
	pen.fillStyle = downward(pen, top, base, [faded(lit), faded(blend(lit, shade, 0.25)), hazy]);
	shape(pen, [...left, ...ridge.toReversed()].flat());
	pen.fillStyle = downward(pen, top, base, [faded(shade), faded(blend(shade, range, 0.4)), hazy]);
	shape(pen, [...right, ...ridge.toReversed()].flat());
	// Ribs of rock run down both sides, more of them further down.
	for (const [side, count] of [
		[left, 13],
		[right, 11],
	] as const)
		for (let rib = 0; rib < count; rib++) {
			const from = 1 + Math.floor(random(seed + n, rib, 21) * (steps - 5));
			const share = 0.12 + random(seed + n, rib, 22) * 0.8;
			const long = 2 + Math.floor(random(seed + n, rib, 23) * 4);
			const thick = tall * (0.01 + random(seed + n, rib, 24) * 0.022);
			const spine: number[][] = [];
			for (let at = from; at <= Math.min(steps, from + long); at++) {
				const [outer, inner] = [side[at]!, ridge[at]!];
				spine.push([
					inner[0]! + (outer[0]! - inner[0]!) * share + (random(seed + rib, at, 25) - 0.5) * tall * 0.03,
					inner[1]! + (outer[1]! - inner[1]!) * share,
				]);
			}
			const down = from / steps;
			pen.fillStyle = alpha(faded(rock), (side === left ? 0.55 : 0.7) * (1 - down * 0.75));
			shape(pen, [
				...spine.flatMap(([at, y], k) => [at! - (thick * k) / spine.length, y!]),
				...spine.toReversed().flatMap(([at, y], k) => [at! + thick * (1 - k / spine.length), y! + thick * 0.4]),
			]);
		}
}

function fir(pen: Pen, x: number, base: number, tall: number, body: string, snow: string, lean: number): void {
	for (let tier = 0; tier < 4; tier++) {
		const [top, half] = [base - tall * (1 - tier * 0.2), tall * (0.1 + tier * 0.055)];
		const foot = top + tall * 0.36;
		pen.fillStyle = body;
		shape(pen, [
			x,
			top,
			x + half,
			foot,
			x + half * 0.3,
			foot - tall * 0.03,
			x - half * 0.3,
			foot - tall * 0.03,
			x - half,
			foot,
		]);
		pen.fillStyle = snow;
		shape(pen, [
			x,
			top,
			x - half * 0.15,
			top + tall * 0.17,
			x - half * 0.5,
			top + tall * 0.21,
			x - half * 0.95,
			foot - tall * 0.015,
			x - half * 0.62,
			top + tall * 0.18,
		]);
	}
	pen.fillStyle = body;
	pen.fillRect(x - tall * 0.02 + lean, base - tall * 0.05, tall * 0.04, tall * 0.07);
}

/** A slope of snow from edge to edge, and how high it is at x. */
const slope = (seed: number, n: number, width: number, height: number, base: number, swing: number) => (x: number) =>
	height *
	(base +
		swing * Math.sin((x / width) * TURN * (0.55 + n * 0.2) + random(seed, n, 31) * TURN) +
		swing * 0.3 * Math.sin((x / width) * TURN * 1.9 + random(seed, n, 32) * TURN));

function snowfield(
	pen: Pen,
	width: number,
	height: number,
	at: (x: number) => number,
	colors: readonly string[],
): void {
	const points = [0, height];
	let highest = height;
	for (let x = 0; x <= width + 12; x += 12) {
		points.push(x, at(x));
		highest = Math.min(highest, at(x));
	}
	points.push(width + 12, height);
	pen.fillStyle = downward(pen, highest, height, colors);
	shape(pen, points);
}

/** Where the hut stands. */
function hutOf({ width, height, seed }: Moment) {
	const x = width * (0.6 + random(seed, 1, 41) * 0.2);
	const near = slope(seed, 5, width, height, 0.83, 0.035);
	return { x, y: near(x) + height * 0.012, size: Math.min(width * 0.09, height * 0.1) };
}

function land(pen: Pen, moment: Moment): void {
	const { width, height, seed, density, palette } = moment;
	const { shine, inks, deep, warm, isDark } = palette;
	const [air, range, haze] = inks;
	const hazy = isDark ? blend(air, range, 0.35) : haze;
	const rows = [
		{ far: 0.66, top: 0.3, spread: 0.1, base: 0.68, count: 6 },
		{ far: 0.36, top: 0.2, spread: 0.17, base: 0.76, count: 4 },
		{ far: 0.06, top: 0.4, spread: 0.13, base: 0.85, count: 4 },
	];
	rows.forEach(({ far, top, spread, base, count }, row) => {
		const all = Array.from({ length: count }, (_, n) => ({
			n: row * 10 + n,
			x: width * ((n + 0.5 + (random(seed, n, 50 + row) - 0.5) * 0.7) / count + (row === 1 ? 0.04 : 0)),
			top: height * (top + random(seed, n, 53 + row) * spread),
		}));
		for (const { n, x, top: summit } of all.toSorted((one, other) => one.top - other.top))
			mountain(pen, moment, n, { x, top: summit, base: height * base, far });
		// Haze lies in the valley before the next.
		const [from, to] = [height * (base - 0.2), height * base];
		pen.fillStyle = downward(pen, from, to, [alpha(hazy, 0), alpha(hazy, 0.55), alpha(hazy, 0.95)]);
		pen.fillRect(0, from, width, height - from);
	});
	const snow = isDark ? blend(range, shine, 0.35) : shine;
	const dim = isDark ? blend(air, range, 0.5) : blend(haze, range, 0.28);
	const fields = [
		{ at: slope(seed, 4, width, height, 0.755, 0.03), far: 0.45, trees: 40, tall: 0.055 },
		{ at: slope(seed, 5, width, height, 0.83, 0.035), far: 0.12, trees: 26, tall: 0.11 },
	];
	fields.forEach(({ at, far, trees, tall }, n) => {
		snowfield(pen, width, height, at, [blend(snow, hazy, far), blend(dim, hazy, far * 0.6), dim]);
		const hut = hutOf(moment);
		const count = Math.round((trees * (0.35 + density * 1.3) * width) / 1400);
		for (let tree = 0; tree < count; tree++) {
			// In groups, with clearings between them.
			const group = Math.floor(random(seed + n, tree, 61) * 5);
			const x = width * (random(seed + n, group, 62) + (random(seed + n, tree, 63) - 0.5) * 0.2);
			if (n === 1 && Math.abs(x - hut.x) < hut.size * 1.25) continue;
			const size = height * tall * (0.6 + random(seed + n, tree, 64) * 0.7);
			fir(
				pen,
				x,
				at(x) + size * 0.06 + random(seed, tree, 65) * height * 0.02,
				size,
				blend(deep, hazy, far),
				blend(snow, hazy, far * 0.7),
				0,
			);
		}
	});
	const { x, y, size } = hutOf(moment);
	const wall = isDark ? blend(deep, warm, 0.2) : blend(deep, warm, 0.35);
	if (isDark) glow(pen, x - size * 0.1, y - size * 0.1, size * 2.2, warm, 0.4);
	pen.fillStyle = wall;
	shape(pen, [
		x - size * 0.42,
		y - size * 0.4,
		x + size * 0.42,
		y - size * 0.4,
		x + size * 0.42,
		y,
		x - size * 0.42,
		y,
	]);
	shape(pen, [x - size * 0.42, y - size * 0.38, x, y - size * 0.78, x + size * 0.42, y - size * 0.38]);
	pen.fillStyle = alpha(deep, 0.45);
	for (let log = 1; log < 5; log++) pen.fillRect(x - size * 0.42, y - log * size * 0.08, size * 0.84, size * 0.012);
	pen.fillStyle = deep;
	pen.fillRect(x + size * 0.2, y - size * 0.92, size * 0.11, size * 0.34);
	pen.fillRect(x + size * 0.1, y - size * 0.3, size * 0.17, size * 0.3);
	for (const [left, up, wide] of [
		[-0.29, 0.3, 0.22],
		[-0.075, 0.58, 0.15],
	] as const) {
		pen.fillStyle = isDark ? warm : blend(warm, shine, 0.25);
		pen.fillRect(x + size * left, y - size * up, size * wide, size * 0.16);
		pen.fillStyle = wall;
		pen.fillRect(x + size * (left + wide / 2 - 0.008), y - size * up, size * 0.016, size * 0.16);
	}
	pen.fillStyle = isDark ? blend(range, shine, 0.75) : shine;
	shape(pen, [
		x,
		y - size * 0.92,
		x + size * 0.6,
		y - size * 0.35,
		x + size * 0.56,
		y - size * 0.25,
		x,
		y - size * 0.76,
		x - size * 0.56,
		y - size * 0.25,
		x - size * 0.6,
		y - size * 0.35,
	]);
	pen.fillRect(x + size * 0.185, y - size * 0.96, size * 0.14, size * 0.05);
	pen.fillStyle = alpha(warm, isDark ? 0.28 : 0.16);
	shape(pen, [
		x - size * 0.29,
		y,
		x - size * 0.07,
		y,
		x + size * 0.02,
		y + size * 0.3,
		x - size * 0.5,
		y + size * 0.3,
	]);
	snowfield(pen, width, height, slope(seed, 6, width, height, 0.95, 0.025), [snow, blend(snow, dim, 0.7)]);
}

/** Folds of light that sway over the ranges. */
function northernLights(pen: Pen, moment: Moment): void {
	const { width, height, time, seed, palette } = moment;
	const [, , green] = palette.inks;
	for (let band = 0; band < 3; band++) {
		const color =
			band === 1 ? blend(green, palette.shine, 0.35) : band === 2 ? blend(green, palette.inks[1], 0.5) : green;
		const step = 10;
		for (let x = -step; x < width + step; x += step) {
			const at = x / width;
			const phase = random(seed, band, 71) * TURN;
			const fold = Math.sin(at * 5 + time * 0.07 + phase) + 0.5 * Math.sin(at * 11 - time * 0.11 + phase * 2);
			const rays = 0.55 + 0.45 * Math.sin(at * 46 + 5 * Math.sin(at * 7 + time * 0.09) + phase);
			const strength = eased(Math.sin(at * 3.1 + time * 0.045 + phase * 3) * 0.5 + 0.62) * (0.35 + 0.65 * rays);
			const tall = height * (0.24 + 0.09 * rays + 0.04 * fold);
			const foot = height * (0.3 + band * 0.06) + fold * height * 0.055;
			stamp(
				pen,
				moment,
				`light ${band}`,
				[step * 2, 100],
				(own) => {
					// Soft to both sides, so that it runs into the next.
					for (let column = 0; column < step * 2; column++) {
						const share = 1 - Math.abs(column + 0.5 - step) / step;
						own.fillStyle = downward(
							own,
							0,
							100,
							[0, 0.25, 0.6, 1, 0].map((full) => alpha(color, full * share)),
						);
						own.fillRect(column, 0, 1, 100);
					}
				},
				{ x: x - step, y: foot - tall, width: step * 2, height: tall, opacity: strength },
			);
		}
	}
}

function cloud(pen: Pen, moment: Moment, n: number, wide: number): void {
	const { palette, seed } = moment;
	const color = palette.isDark ? blend(palette.inks[0], palette.inks[1], 0.7) : palette.shine;
	for (let puff = 0; puff < 16; puff++) {
		const at = random(seed + n, puff, 81);
		const size = wide * (0.07 + 0.09 * Math.sin(at * Math.PI));
		glow(
			pen,
			wide * (0.17 + at * 0.66),
			wide * (0.17 + (random(seed + n, puff, 82) - 0.5) * 0.07),
			size,
			color,
			palette.isDark ? 0.3 : 0.6,
		);
	}
}

export function mountains(pen: Pen, moment: Moment): void {
	const { width, height, time, density, seed, palette } = moment;
	const { shine, inks, isDark, ground, warm } = palette;
	const [air, range, haze] = inks;
	const all = [width, height] as const;
	const moon = { x: width * (0.3 + random(seed, 2, 3) * 0.12), y: height * 0.15 };
	stamp(pen, moment, "sky", all, (own) => {
		own.fillStyle = isDark
			? downward(own, 0, height * 0.8, [blend(ground, air, 0.3), air, blend(air, range, 0.6)])
			: downward(own, 0, height * 0.75, [air, blend(air, haze, 0.55), haze]);
		own.fillRect(0, 0, width, height);
		if (isDark)
			for (let n = 0; n < 170; n++) {
				own.fillStyle = alpha(shine, 0.25 + random(seed, n, 93) * 0.75);
				disc(
					own,
					random(seed, n, 91) * width,
					random(seed, n, 92) * height * 0.6,
					0.5 + random(seed, n, 94) ** 3 * 1.3,
				);
			}
		glow(
			own,
			moon.x,
			moon.y,
			height * (isDark ? 0.3 : 0.55),
			isDark ? shine : blend(shine, warm, 0.3),
			isDark ? 0.5 : 0.8,
		);
		own.fillStyle = isDark ? shine : blend(shine, warm, 0.12);
		disc(own, moon.x, moon.y, height * 0.034);
		if (isDark) {
			own.fillStyle = alpha(range, 0.3);
			for (const [dx, dy, size] of [
				[-0.3, -0.2, 0.25],
				[0.25, 0.25, 0.32],
				[0.3, -0.4, 0.15],
			] as const)
				disc(own, moon.x + dx * height * 0.034, moon.y + dy * height * 0.034, size * height * 0.034);
		}
	});
	if (isDark) northernLights(pen, moment);
	const drifting = (n: number, up: number, pace: number, opacity: number) => {
		const wide = Math.max(420, width * (0.34 + n * 0.05));
		const way = width + wide * 1.2;
		stamp(pen, moment, `cloud ${n}`, [wide, wide * 0.34], (own) => cloud(own, moment, n, wide), {
			x: wrapped(random(seed, n, 95) * way + time * pace, way) - wide * 1.1,
			y: height * up - wide * 0.17,
			opacity,
		});
	};
	drifting(0, 0.13, 3.2, 0.9);
	drifting(1, 0.25, 4.4, 0.8);
	stamp(pen, moment, "land", all, (own) => land(own, moment));
	drifting(2, 0.56, 6, isDark ? 0.5 : 0.75);
	drifting(3, 0.62, 5, isDark ? 0.45 : 0.7);
	const hut = hutOf(moment);
	for (let puff = 0; puff < 9; puff++) {
		const age = wrapped(time / 11 + puff / 9, 1);
		glow(
			pen,
			hut.x + hut.size * (0.255 + age * 0.75 + 0.1 * Math.sin(age * 7 + time * 0.3)),
			hut.y - hut.size * (0.98 + age * 1.5),
			hut.size * (0.07 + age * 0.3),
			isDark ? shine : blend(range, haze, 0.5),
			(isDark ? 0.42 : 0.75) * (1 - age) * eased(age, 0, 0.08),
		);
	}
	const flakes = Math.round(((40 + density * 260) * width * height) / 1_300_000);
	pen.fillStyle = shine;
	for (let n = 0; n < flakes; n++) {
		const near = random(seed, n, 101) ** 2.2;
		const way = height + 30;
		const fall = 16 + near * 52;
		const x =
			random(seed, n, 102) * (width + 80) +
			time * (4 + near * 13) +
			Math.sin(time * (0.5 + near * 0.5) + n) * (5 + near * 16);
		pen.globalAlpha = isDark ? 0.45 + near * 0.4 : 0.75 + near * 0.25;
		disc(
			pen,
			wrapped(x, width + 40) - 20,
			wrapped(random(seed, n, 103) * way + time * fall, way) - 15,
			0.9 + near * 3.4,
		);
	}
	pen.globalAlpha = 1;
}
