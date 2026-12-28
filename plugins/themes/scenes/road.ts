// A curvy road: a drive over hills and round bends towards the sun, trees and posts passing by, a car ahead. At night
// headlights, tail lights and a city behind the hills.

import { alpha } from "../tokens.ts";
import { blend, disc, downward, glow, type Moment, type Pen, random, shape, stamp, TURN, wrapped } from "./kit.ts";

/** Of the road, in its own meters: half its width, and the length of one piece. */
const HALF = 3.4;
const PIECE = 5;
const AHEAD = 84;
const EYE = 5.6;
/** Meters a second. */
const PACE = 12;

/** The bends of the road. How far it has turned until z, and gone aside: smooth, wherever it is looked at from. */
const BENDS = [
	{ much: 0.62, long: 36, phase: 1 },
	{ much: 0.4, long: 23, phase: 2.3 },
	{ much: 0.2, long: 83, phase: 0.7 },
] as const;
const turnedAt = (z: number, seed: number) =>
	BENDS.reduce((sum, { much, long, phase }) => sum - much * long * Math.cos(z / long + seed * phase), 0);
const asideAt = (z: number, seed: number) =>
	BENDS.reduce((sum, { much, long, phase }) => sum - much * long * long * Math.sin(z / long + seed * phase), 0);
const SHARP = 0.0084;
const heightAt = (z: number, seed: number) => 4.6 * Math.sin(z / 61 + seed * 1.7) + 1.9 * Math.sin(z / 33 + seed * 3.1);

type Spot = {
	/** The middle of the road there, on the picture. */
	readonly x: number;
	readonly y: number;
	/** Pixels a meter. */
	readonly scale: number;
	readonly z: number;
	/** 0 here, 1 at the end of sight. */
	readonly far: number;
	/** Nothing below this line is hidden by a hill before it. */
	readonly brow: number;
};

function hills(pen: Pen, { seed, palette }: Moment, n: number, [wide, tall]: readonly [number, number]): void {
	const { inks, deep, isDark } = palette;
	const [air, grass, third] = inks;
	const color = isDark
		? blend(blend(air, deep, 0.35), n === 0 ? third : grass, n === 0 ? 0.22 : 0.35)
		: n === 0
			? blend(third, air, 0.35)
			: blend(third, grass, 0.6);
	const points = [0, tall];
	// The picture goes round: its right end is its left one.
	for (let at = 0; at <= 160; at++) {
		const turn = (at / 160) * TURN;
		const phase = random(seed, n, 1) * TURN;
		const up =
			n === 0
				? Math.max(Math.sin(turn * 3 + phase), Math.sin(turn * 5 + phase * 2) * 0.85) * 0.3 +
					0.12 * Math.abs(Math.sin(turn * 11 + phase)) +
					0.45
				: Math.sin(turn * 4 + phase) * 0.18 + Math.sin(turn * 7 + phase * 3) * 0.12 + 0.36;
		points.push((at / 160) * wide, tall * (1 - up));
	}
	points.push(wide, tall);
	pen.fillStyle = downward(pen, 0, tall, [color, blend(color, isDark ? air : inks[0], isDark ? 0.3 : 0.25)]);
	shape(pen, points);
}

function city(pen: Pen, { seed, palette }: Moment, wide: number, tall: number): void {
	const { inks, warm, deep } = palette;
	const [air] = inks;
	for (let n = 0; n < 46; n++) {
		const at = n / 45;
		const high = tall * (0.15 + 0.75 * Math.sin(at * Math.PI) ** 2 * (0.35 + 0.65 * random(seed, n, 11)));
		const [left, across] = [at * wide * 0.96, wide * (0.018 + random(seed, n, 12) * 0.014)];
		pen.fillStyle = blend(deep, air, 0.35 + random(seed, n, 13) * 0.3);
		pen.fillRect(left, tall - high, across, high);
		if (random(seed, n, 14) > 0.8) pen.fillRect(left + across * 0.45, tall - high * 1.18, across * 0.1, high * 0.2);
		pen.fillStyle = warm;
		for (let y = tall - high + 3; y < tall - 2; y += 4.2)
			for (let x = left + 1.6; x < left + across - 1.6; x += 3.4)
				if (random(seed + n, Math.round(x), Math.round(y)) > 0.62) pen.fillRect(x, y, 1.3, 1.9);
	}
}

/** Painted large, as they come close. */
const TREE = [300, 450] as const;

function tree(pen: Pen, { seed, palette }: Moment, kind: number): void {
	const { inks, warm, deep, shine, isDark } = palette;
	const [air, grass, third] = inks;
	pen.scale(3, 3);
	const dark = isDark ? blend(deep, grass, 0.3) : blend(grass, deep, 0.38);
	const lit = isDark ? blend(deep, grass, 0.85) : kind === 2 ? blend(grass, warm, 0.24) : blend(grass, shine, 0.12);
	pen.fillStyle = isDark ? blend(deep, warm, 0.18) : blend(deep, warm, 0.4);
	pen.fillRect(46, 105, 8, 45);
	if (kind === 0) {
		for (let tier = 0; tier < 4; tier++) {
			const [top, half] = [8 + tier * 27, 19 + tier * 8];
			pen.fillStyle = lit;
			shape(pen, [50, top, 50 + half, top + 45, 50 - half, top + 45]);
			pen.fillStyle = dark;
			shape(pen, [50, top, 50 + half, top + 45, 54, top + 45]);
		}
		return;
	}
	const puffs = Array.from({ length: 11 }, (_, n) => {
		const turn = random(seed + kind, n, 21) * TURN;
		const out = Math.sqrt(random(seed + kind, n, 22));
		return [50 + Math.cos(turn) * out * 25, 62 + Math.sin(turn) * out * 34, 16 + random(seed, n, 23) * 9] as const;
	});
	pen.fillStyle = dark;
	for (const [x, y, size] of puffs) disc(pen, x + 3, y + 4, size);
	pen.fillStyle = blend(lit, dark, 0.4);
	for (const [x, y, size] of puffs) disc(pen, x - 1, y - 1, size * 0.86);
	pen.fillStyle = isDark ? blend(lit, air, 0.2) : blend(lit, third, 0.15);
	for (const [x, y, size] of puffs) disc(pen, x - size * 0.3, y - size * 0.34, size * 0.5);
}

/** Something low beside the road, in flower or not. */
function bush(pen: Pen, { seed, palette }: Moment, kind: number): void {
	const { inks, warm, deep, shine, isDark } = palette;
	const [, grass, third] = inks;
	for (let n = 0; n < 16; n++) {
		const at = random(seed + kind, n, 71);
		pen.fillStyle = isDark ? blend(deep, grass, 0.4 + at * 0.4) : blend(grass, deep, 0.3 - at * 0.25);
		disc(
			pen,
			18 + at * 84,
			50 - Math.sin(at * Math.PI) * 24 * random(seed + kind, n, 72),
			9 + random(seed, n, 73) * 7,
		);
	}
	if (kind === 0) return;
	pen.fillStyle = kind === 1 ? (isDark ? blend(third, shine, 0.4) : shine) : warm;
	for (let n = 0; n < 14; n++)
		disc(pen, 14 + random(seed + kind, n, 74) * 92, 22 + random(seed + kind, n, 75) * 30, 2.2);
}

/** The back of a small car. */
function car(pen: Pen, { palette }: Moment): void {
	const { inks, warm, deep, shine, isDark } = palette;
	const [air, , third] = inks;
	pen.scale(2, 2);
	const paint = isDark ? blend(third, air, 0.3) : warm;
	const dark = blend(paint, deep, 0.55);
	pen.fillStyle = alpha(deep, 0.5);
	pen.beginPath();
	pen.ellipse(50, 78, 50, 5, 0, 0, TURN);
	pen.fill();
	pen.fillStyle = isDark ? deep : blend(deep, air, 0.05);
	pen.fillRect(12, 58, 15, 21);
	pen.fillRect(73, 58, 15, 21);
	pen.fillStyle = paint;
	pen.beginPath();
	pen.moveTo(20, 34);
	pen.quadraticCurveTo(25, 6, 36, 5);
	pen.lineTo(64, 5);
	pen.quadraticCurveTo(75, 6, 80, 34);
	pen.quadraticCurveTo(96, 37, 95, 55);
	pen.quadraticCurveTo(95, 68, 88, 68);
	pen.lineTo(12, 68);
	pen.quadraticCurveTo(5, 68, 5, 55);
	pen.quadraticCurveTo(4, 37, 20, 34);
	pen.fill();
	pen.fillStyle = isDark ? blend(air, shine, 0.3) : blend(air, shine, 0.45);
	pen.beginPath();
	pen.moveTo(28, 32);
	pen.quadraticCurveTo(31, 12, 38, 11);
	pen.lineTo(62, 11);
	pen.quadraticCurveTo(69, 12, 72, 32);
	pen.fill();
	pen.fillStyle = dark;
	pen.fillRect(5, 57, 90, 6);
	pen.fillStyle = shine;
	pen.fillRect(39, 45, 22, 8);
	pen.fillStyle = isDark ? warm : blend(warm, deep, 0.5);
	for (const x of [16, 84]) disc(pen, x, 46, 6.5);
}

export function road(pen: Pen, moment: Moment): void {
	const { width, height, time, density, seed, palette } = moment;
	const { shine, inks, warm, deep, isDark, ground } = palette;
	const [air, grass, third] = inks;
	const lead = seed % 50;
	const here = time * PACE + 1000;
	const horizon = height * 0.47;
	const heading = turnedAt(here, lead);
	const sun = { x: width * 0.6 - heading * width * 0.0022, y: horizon - height * 0.1 };
	const haze = isDark ? blend(air, third, 0.45) : blend(blend(shine, warm, 0.3), air, 0.12);
	stamp(pen, moment, "sky", [width, height], (own) => {
		own.fillStyle = isDark
			? downward(own, 0, horizon * 1.1, [blend(ground, air, 0.4), air, blend(air, third, 0.75)])
			: downward(own, 0, horizon * 1.1, [air, blend(air, shine, 0.5), haze]);
		own.fillRect(0, 0, width, height);
		if (isDark)
			for (let n = 0; n < 130; n++) {
				own.fillStyle = alpha(shine, 0.2 + random(seed, n, 33) * 0.8);
				disc(
					own,
					random(seed, n, 31) * width,
					random(seed, n, 32) * horizon * 0.8,
					0.5 + random(seed, n, 34) ** 3 * 1.2,
				);
			}
	});
	if (isDark) {
		glow(pen, sun.x, horizon, height * 0.62, third, 0.75);
		glow(pen, sun.x, horizon + height * 0.03, height * 0.3, warm, 0.6);
	} else {
		glow(pen, sun.x, sun.y, height * 0.55, shine, 0.9);
		glow(pen, sun.x, sun.y, height * 0.26, warm, 0.55);
		pen.fillStyle = blend(shine, warm, 0.2);
		disc(pen, sun.x, sun.y, height * 0.055);
	}
	const wide = Math.max(width, height * 1.4) * 1.5;
	for (const n of [0, 1]) {
		if (n === 1 && isDark) {
			const [long, tall] = [Math.max(300, width * 0.42), height * 0.13];
			stamp(pen, moment, "city", [long, tall], (own) => city(own, moment, long, tall), {
				x: sun.x - long / 2,
				y: horizon - tall * 0.9,
			});
		}
		const tall = height * (n === 0 ? 0.17 : 0.12);
		const left = -wrapped(heading * width * (n === 0 ? 0.0028 : 0.0045), wide);
		for (const at of [left, left + wide - 1])
			if (at < width)
				stamp(pen, moment, `hills ${n}`, [wide, tall], (own) => hills(own, moment, n, [wide, tall]), {
					x: at,
					y: horizon - tall * (n === 0 ? 0.78 : 0.72),
				});
	}
	// Everything below the hills first, for where the road dips out of sight.
	pen.fillStyle = blend(grass, haze, 0.55);
	pen.fillRect(0, horizon + height * 0.03, width, height);

	const lens = Math.min(height * 0.85, width * 0.8);
	const eye = heightAt(here, lead) + EYE;
	const pitch = (heightAt(here + 45, lead) - heightAt(here, lead)) * 0.4;
	const first = Math.floor(here / PIECE);
	const spots: Spot[] = [];
	let brow = height;
	for (let n = 0; n <= AHEAD; n++) {
		const z = (first + n) * PIECE;
		const away = Math.max(1.6, z - here);
		const across = SHARP * (asideAt(z, lead) - asideAt(here, lead) - heading * (z - here));
		const scale = lens / away;
		const y =
			horizon + height * 0.03 + (eye - heightAt(z, lead) + (pitch * away) / 45) * scale * 0.9 - height * 0.015;
		spots.push({ x: width * 0.52 + across * scale, y, scale, z, far: Math.min(1, away / (AHEAD * PIECE)), brow });
		brow = Math.min(brow, y);
	}
	const beam = blend(shine, warm, 0.3);
	const asphalt = isDark ? blend(deep, air, 0.35) : blend(deep, shine, 0.32);
	for (let n = AHEAD - 1; n >= 0; n--) {
		const [near, next] = [spots[n]!, spots[n + 1]!];
		if (next.y < near.y && next.y < near.brow + 1) {
			const faint = near.far ** 1.3 * 0.85;
			// In the dark the headlights reach this far.
			const lamp = isDark ? Math.max(0, 1 - near.far * 6.5) ** 1.5 : 0;
			const isEven = Math.floor(near.z / 20) % 2 === 0;
			const of = (color: string, light = 0.5) => blend(blend(color, beam, lamp * light), haze, faint);
			const strip = (from: number, to: number, color: string) => {
				pen.fillStyle = color;
				shape(pen, [
					near.x + from * near.scale,
					near.y + 1.5,
					near.x + to * near.scale,
					near.y + 1.5,
					next.x + to * next.scale,
					next.y,
					next.x + from * next.scale,
					next.y,
				]);
			};
			pen.fillStyle = of(
				isDark
					? blend(grass, deep, isEven ? 0.35 : 0.45)
					: blend(grass, isEven ? shine : third, isEven ? 0.1 : 0.12),
				0.18,
			);
			pen.fillRect(0, next.y + 0.9, width, near.y - next.y + 1.2);
			strip(-HALF * 1.24, HALF * 1.24, of(isDark ? blend(grass, deep, 0.7) : blend(grass, warm, 0.3), 0.25));
			strip(-HALF, HALF, of(isEven ? asphalt : blend(asphalt, deep, 0.07)));
			if (near.far < 0.6) {
				const line = of(isDark ? blend(asphalt, shine, 0.55 + lamp * 0.45) : shine, 0.2);
				strip(-HALF * 0.93, -HALF * 0.89, line);
				strip(HALF * 0.89, HALF * 0.93, line);
				if (Math.floor(near.z / PIECE) % 3 === 0) strip(-0.09, 0.09, line);
			}
		}
		const thing = first + n;
		const clip = near.brow;
		const put = (
			name: string,
			[w, h]: readonly [number, number],
			paint: (pen: Pen) => void,
			x: number,
			meters: number,
		) => {
			const tall = meters * near.scale;
			const [left, top] = [near.x + x * near.scale - (tall * w) / h / 2, near.y - tall];
			if (top > clip || left > width || left + (tall * w) / h < 0) return;
			const isHidden = near.y > clip + 1;
			if (isHidden) {
				pen.save();
				pen.beginPath();
				pen.rect(0, 0, width, clip);
				pen.clip();
			}
			stamp(pen, moment, name, [w, h], paint, {
				x: left,
				y: top,
				width: (tall * w) / h,
				height: tall,
				opacity: Math.min(1, (1 - near.far) * 4),
			});
			if (isHidden) pen.restore();
		};
		if (n > 1) {
			for (const side of [-1, 1]) {
				if (random(seed, thing, 41 + side) > 0.3 + density * 0.55) continue;
				const kind = Math.floor(random(seed, Math.floor(thing / 9), 44 + side) * 2.99);
				const out = HALF * (1.75 + random(seed, thing, 47 + side) * 4.2);
				put(
					`tree ${kind}`,
					TREE,
					(own) => tree(own, moment, kind),
					side * out,
					5 + random(seed, thing, 50 + side) * 4.5,
				);
			}
			for (const side of [-1, 1])
				if (random(seed, thing, 61 + side) < 0.25 + density * 0.6)
					put(
						`bush ${thing % 3}`,
						[120, 60],
						(own) => bush(own, moment, thing % 3),
						side * HALF * (1.45 + random(seed, thing, 64 + side) * 2.6),
						0.7 + random(seed, thing, 67 + side) * 0.9,
					);
			if (thing % 4 === 0)
				for (const side of [-1, 1])
					put(
						"post",
						[10, 60],
						(own) => {
							own.fillStyle = isDark ? blend(air, shine, 0.75) : shine;
							own.fillRect(2, 0, 6, 60);
							own.fillStyle = isDark ? warm : deep;
							own.fillRect(2, 8, 6, 9);
						},
						side * HALF * 1.17,
						1,
					);
		}
		// The car ahead keeps its distance, more or less.
		const gap = 46 + 13 * Math.sin(time * 0.11);
		if (thing === Math.floor((here + gap) / PIECE)) {
			const part = (here + gap) / PIECE - thing;
			const size = near.scale + (next.scale - near.scale) * part;
			const [x, y] = [near.x + (next.x - near.x) * part + HALF * 0.48 * size, near.y + (next.y - near.y) * part];
			if (y < near.brow + 4) {
				const w = 2.3 * size;
				stamp(pen, moment, "car", [200, 160], (own) => car(own, moment), {
					x: x - w / 2,
					y: y - w * 0.79,
					width: w,
					height: w * 0.8,
				});
				if (isDark) for (const at of [-0.34, 0.34]) glow(pen, x + at * w, y - w * 0.33, w * 0.42, warm, 0.9);
			}
		}
		// Now and then someone comes the other way.
		if (isDark) {
			const met = wrapped(620 - time * (PACE + 21), 1500);
			if (met < AHEAD * PIECE && thing === Math.floor((here + met) / PIECE) && near.y < near.brow + 2)
				for (const at of [-0.72, 0.72]) {
					const [x, y] = [near.x + (-HALF * 0.48 + at) * near.scale, near.y - 0.7 * near.scale];
					glow(pen, x, y, Math.min(height * 0.14, 3 + near.scale * 1.1), blend(shine, warm, 0.35), 0.95);
				}
		}
	}
}
