// Under water: light that falls in from above, rocks and coral, kelp that sways, fish that turn together, a jellyfish
// and bubbles. At night the small creatures glow.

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

/** The floor at x, 0 to 1 of the height. */
const floorAt = (seed: number, at: number) =>
	0.885 + 0.025 * Math.sin(at * 4.2 + seed) + 0.012 * Math.sin(at * 11 + seed * 2);

/** Rocks far off, paler the further away. */
function ridges(pen: Pen, { width, height, seed, palette }: Moment): void {
	const { inks, deep, isDark } = palette;
	const [light, water] = inks;
	for (let n = 0; n < 3; n++) {
		const near = n / 2;
		const color = isDark
			? blend(water, deep, 0.25 + near * 0.55)
			: blend(blend(light, water, 0.75), deep, 0.08 + near * 0.3);
		const points = [0, height];
		for (let x = 0; x <= width + 10; x += 10) {
			const at = x / width;
			const phase = random(seed, n, 1) * TURN;
			const hill = Math.sin(at * (4 + n) + phase) * 0.6 + Math.sin(at * (9 + n * 2) + phase * 2) * 0.3;
			// Steep sides and flat tops, as a reef has them.
			const reef =
				eased(hill, -0.35, 0.35) * (0.2 - n * 0.035) +
				0.012 * Math.sin(at * 60 + phase) +
				0.008 * Math.sin(at * 140);
			points.push(x, height * (0.82 + n * 0.03 - reef));
		}
		points.push(width + 10, height);
		pen.fillStyle = downward(pen, height * 0.55, height, [color, blend(color, water, isDark ? 0.2 : 0.35)]);
		shape(pen, points);
	}
}

/** A coral that branches. */
function branch(pen: Pen, seed: number, x: number, y: number, long: number, angle: number, depth: number): void {
	const [toX, toY] = [x + Math.cos(angle) * long, y + Math.sin(angle) * long];
	pen.lineWidth = Math.max(1.5, long * 0.2);
	pen.beginPath();
	pen.moveTo(x, y);
	pen.lineTo(toX, toY);
	pen.stroke();
	if (depth === 0) return;
	const arms = 2 + (random(seed, depth, 11) > 0.55 ? 1 : 0);
	for (let arm = 0; arm < arms; arm++) {
		const turn = ((arm + 0.5) / arms - 0.5) * 1.15 + (random(seed + arm, depth, 12) - 0.5) * 0.35;
		branch(
			pen,
			seed * 3 + arm + 1,
			toX,
			toY,
			long * (0.68 + random(seed + arm, depth, 13) * 0.16),
			angle + turn,
			depth - 1,
		);
	}
}

function coral(pen: Pen, { seed, palette }: Moment, n: number, x: number, y: number, size: number): void {
	const { inks, shine, warm, deep, isDark } = palette;
	const [, water, pink] = inks;
	const color = [pink, warm, blend(pink, warm, 0.5), blend(pink, water, 0.45)][n % 4]!;
	const lit = blend(color, shine, isDark ? 0.25 : 0.4);
	const dim = blend(color, isDark ? deep : water, 0.4);
	const kind = Math.floor(random(seed, n, 21) * 4);
	if (kind === 0) {
		pen.lineCap = "round";
		pen.strokeStyle = dim;
		branch(pen, seed + n, x + size * 0.05, y, size * 0.34, -Math.PI / 2, 4);
		pen.strokeStyle = color;
		branch(pen, seed + n, x, y, size * 0.34, -Math.PI / 2, 4);
	} else if (kind === 1) {
		// A round one with furrows.
		const body = pen.createRadialGradient(
			x - size * 0.2,
			y - size * 0.45,
			size * 0.05,
			x,
			y - size * 0.1,
			size * 0.65,
		);
		body.addColorStop(0, lit);
		body.addColorStop(1, dim);
		pen.fillStyle = body;
		pen.beginPath();
		pen.ellipse(x, y, size * 0.6, size * 0.52, 0, Math.PI, TURN);
		pen.fill();
		pen.strokeStyle = alpha(dim, 0.8);
		pen.lineWidth = size * 0.022;
		for (let ring = 1; ring < 5; ring++) {
			pen.beginPath();
			for (let at = 0; at <= 24; at++) {
				const turn = Math.PI + (at / 24) * Math.PI;
				const far = ring * 0.115 + 0.022 * Math.sin(at * 2.4 + ring);
				pen.lineTo(x + Math.cos(turn) * size * far, y + Math.sin(turn) * size * far * 0.87);
			}
			pen.stroke();
		}
	} else if (kind === 2) {
		// Tubes.
		for (let tube = 0; tube < 6; tube++) {
			const tall = size * (0.45 + random(seed + n, tube, 22) * 0.6);
			const wide = size * (0.09 + random(seed + n, tube, 23) * 0.05);
			const left = x + (tube - 2.5) * size * 0.17;
			const body = pen.createLinearGradient(left - wide, 0, left + wide, 0);
			body.addColorStop(0, lit);
			body.addColorStop(1, dim);
			pen.fillStyle = body;
			shape(pen, [left - wide * 0.75, y, left - wide, y - tall, left + wide, y - tall, left + wide * 0.75, y]);
			pen.fillStyle = lit;
			pen.beginPath();
			pen.ellipse(left, y - tall, wide, wide * 0.45, 0, 0, TURN);
			pen.fill();
			pen.fillStyle = dim;
			pen.beginPath();
			pen.ellipse(left, y - tall, wide * 0.62, wide * 0.26, 0, 0, TURN);
			pen.fill();
		}
	} else {
		// A fan.
		pen.strokeStyle = color;
		pen.lineCap = "round";
		for (let rib = 0; rib <= 12; rib++) {
			const turn = -Math.PI / 2 + (rib / 12 - 0.5) * 2;
			const long = size * (0.95 - Math.abs(rib / 12 - 0.5) * 0.5);
			pen.lineWidth = size * 0.025;
			pen.beginPath();
			pen.moveTo(x, y);
			pen.quadraticCurveTo(
				x + Math.cos(turn) * long * 0.4,
				y - long * 0.55,
				x + Math.cos(turn) * long,
				y + Math.sin(turn) * long,
			);
			pen.stroke();
		}
		pen.fillStyle = alpha(color, 0.4);
		pen.beginPath();
		pen.moveTo(x, y);
		for (let at = 0; at <= 24; at++) {
			const turn = -Math.PI / 2 + (at / 24 - 0.5) * 2.05;
			const long = size * (0.98 - Math.abs(at / 24 - 0.5) * 0.5 + 0.03 * Math.sin(at * 2.6));
			pen.lineTo(x + Math.cos(turn) * long, y + Math.sin(turn) * long);
		}
		pen.fill();
	}
}

function floor(pen: Pen, moment: Moment): void {
	const { width, height, seed, density, palette } = moment;
	const { inks, shine, warm, deep, isDark } = palette;
	const [light, water] = inks;
	const sand = isDark ? blend(water, deep, 0.35) : blend(blend(shine, warm, 0.22), light, 0.35);
	const points = [0, height];
	for (let x = 0; x <= width + 12; x += 12) points.push(x, height * floorAt(seed, x / width));
	points.push(width + 12, height);
	pen.fillStyle = downward(pen, height * 0.85, height, [
		isDark ? blend(sand, light, 0.3) : sand,
		isDark ? deep : blend(sand, water, 0.35),
	]);
	shape(pen, points);
	pen.strokeStyle = alpha(isDark ? light : blend(warm, water, 0.4), 0.22);
	pen.lineWidth = 1.5;
	for (let n = 0; n < 40; n++) {
		const at = random(seed, n, 31);
		const y = height * (floorAt(seed, at) + 0.015 + random(seed, n, 32) * 0.1);
		const long = width * (0.02 + random(seed, n, 33) * 0.04);
		pen.beginPath();
		pen.moveTo(at * width - long, y);
		pen.quadraticCurveTo(at * width, y - 5, at * width + long, y);
		pen.stroke();
	}
	const count = Math.round((5 + density * 14) * Math.min(1.5, Math.max(0.6, width / 1200)));
	for (let n = 0; n < count; n++) {
		const group = Math.floor(random(seed, n, 34) * 4);
		const at = random(seed, group, 35) * 0.94 + (random(seed, n, 36) - 0.5) * 0.22 + 0.03;
		const size = height * (0.05 + random(seed, n, 37) * 0.085);
		const y = height * (floorAt(seed, at) + 0.012 + random(seed, n, 38) * 0.05);
		pen.fillStyle = alpha(deep, isDark ? 0.5 : 0.18);
		pen.beginPath();
		pen.ellipse(at * width, y, size * 0.75, size * 0.09, 0, 0, TURN);
		pen.fill();
		coral(pen, moment, n, at * width, y, size);
	}
}

/** A stem that bends more the higher it gets, with leaves to both sides. */
function kelp(
	pen: Pen,
	{ time, width, height, palette, seed }: Moment,
	n: number,
	x: number,
	tall: number,
	near: number,
): void {
	const { inks, deep, isDark } = palette;
	const [, water] = inks;
	const color = blend(deep, water, isDark ? 0.35 - near * 0.25 : 0.55 - near * 0.5);
	const base = height * (floorAt(seed, x / width) + 0.02 + near * 0.05);
	const phase = random(seed, n, 41) * TURN;
	const steps = 13;
	const spine: number[][] = [];
	for (let at = 0; at <= steps; at++) {
		const up = at / steps;
		const sway = Math.sin(time * 0.55 + phase - up * 2.4) * 0.75 + Math.sin(time * 0.31 + x * 0.004) * 0.6;
		spine.push([x + sway * tall * 0.1 * up ** 1.4, base - tall * up]);
	}
	pen.strokeStyle = color;
	pen.lineCap = "round";
	pen.lineWidth = 1.5 + near * 2;
	pen.beginPath();
	for (const [at, y] of spine) pen.lineTo(at!, y!);
	pen.stroke();
	pen.fillStyle = color;
	pen.beginPath();
	for (let at = 1; at <= steps; at++) {
		const [px, py] = spine[at] as [number, number];
		const long = tall * 0.13 * (1.15 - (at / steps) * 0.55);
		for (const side of [-1, 1]) {
			const droop = 0.35 + 0.25 * Math.sin(time * 0.8 + phase + at * 0.7 + side);
			const [tx, ty] = [px + side * long, py - long * droop];
			pen.moveTo(px, py);
			pen.quadraticCurveTo(px + side * long * 0.45, py - long * (droop + 0.42), tx, ty);
			pen.quadraticCurveTo(px + side * long * 0.5, py + long * 0.06, px, py + long * 0.1);
		}
	}
	pen.fill();
}

export type Paint = { readonly body: string; readonly fin: string; readonly mark: string };

/** A fish at 0, 0 that looks to the right and is 2 long. */
export function fish(pen: Pen, { body, fin, mark }: Paint, beat: number, isLarge: boolean): void {
	const tail = Math.sin(beat) * 0.28;
	pen.fillStyle = fin;
	pen.beginPath();
	pen.moveTo(-0.6, 0);
	pen.quadraticCurveTo(-0.95, -0.12 + tail * 0.4, -1.3, -0.46 + tail);
	pen.quadraticCurveTo(-1.12, tail, -1.3, 0.42 + tail);
	pen.quadraticCurveTo(-0.95, 0.12 + tail * 0.4, -0.6, 0);
	pen.moveTo(-0.35, -0.3);
	pen.quadraticCurveTo(0, -0.78, 0.35, -0.3);
	pen.fill();
	pen.fillStyle = body;
	pen.beginPath();
	pen.moveTo(1, 0.02);
	pen.quadraticCurveTo(0.3, -0.62, -0.75, -0.06);
	pen.lineTo(-0.75, 0.08);
	pen.quadraticCurveTo(0.3, 0.6, 1, 0.02);
	pen.fill();
	if (!isLarge) return;
	pen.fillStyle = mark;
	for (const at of [0.42, -0.08]) {
		pen.beginPath();
		pen.moveTo(at, -0.29);
		pen.quadraticCurveTo(at + 0.13, 0, at, 0.29);
		pen.lineTo(at - 0.16, 0.27);
		pen.quadraticCurveTo(at - 0.03, 0, at - 0.16, -0.27);
		pen.fill();
	}
	disc(pen, 0.7, -0.06, 0.085);
	pen.fillStyle = fin;
	pen.beginPath();
	pen.moveTo(0.15, 0.08);
	pen.quadraticCurveTo(-0.1, 0.42 + tail * 0.5, -0.22, 0.3 + tail * 0.5);
	pen.fill();
}

/** Where a school is: a wide loop with small turns in it. */
function pathOf({ width, height, seed }: Moment, school: number, time: number): readonly [number, number] {
	const phase = random(seed, school, 51) * TURN;
	const pace = 0.1 + random(seed, school, 52) * 0.05;
	const way = time * pace + phase;
	return [
		width * (0.54 + 0.44 * Math.sin(way) + 0.07 * Math.sin(way * 3.1)),
		height * (0.27 + school * 0.13 + 0.12 * Math.sin(way * 1.7 + phase) + 0.035 * Math.sin(way * 4.3)),
	];
}

function school(pen: Pen, moment: Moment, n: number, count: number, size: number, paint: Paint): void {
	const { time, seed } = moment;
	const spread = size * (3.2 + Math.sqrt(count) * 1.5);
	for (let one = 0; one < count; one++) {
		const [ahead, side] = [(random(seed + n, one, 61) - 0.5) * 2, (random(seed + n, one, 62) - 0.5) * 2];
		// Those behind swim, and turn, where those ahead have been.
		const late = time - (ahead + 1) * 0.95;
		const [x, y] = pathOf(moment, n, late);
		const [nextX, nextY] = pathOf(moment, n, late + 0.4);
		const facing = Math.max(-1, Math.min(1, (nextX - x) / (moment.width * 0.006)));
		const own = random(seed + n, one, 63);
		pen.save();
		pen.translate(
			x + Math.sin(time * 0.6 + own * 9) * size * 0.5 - ahead * spread * 0.5 * facing,
			y + side * spread * 0.42 * (1 - Math.abs(ahead) * 0.4) + Math.sin(time * 0.9 + own * 20) * size * 0.4,
		);
		pen.rotate(Math.atan2(nextY - y, Math.abs(nextX - x) + moment.width * 0.006) * Math.sign(facing || 1) * 0.6);
		const scale = size * (0.8 + own * 0.4);
		pen.scale(scale * (Math.abs(facing) < 0.25 ? 0.25 * Math.sign(facing || 1) : facing), scale);
		fish(pen, paint, time * (5 + own * 2) + own * 20, size > 13);
		pen.restore();
	}
}

function jellyfish(pen: Pen, { width, height, time, seed, palette }: Moment): void {
	const { inks, shine, isDark } = palette;
	const [light, , pink] = inks;
	const size = height * 0.055;
	const pulse = Math.sin(time * 1.1);
	const x = width * (0.8 + 0.08 * Math.sin(time * 0.05 + seed)) + size * 0.3 * Math.sin(time * 0.3);
	const y = height * (0.4 + 0.13 * Math.sin(time * 0.06 + seed * 2)) - pulse * size * 0.12;
	const [wide, tall] = [size * (1 + pulse * 0.13), size * (1 - pulse * 0.12)];
	const color = isDark ? blend(pink, shine, 0.35) : pink;
	glow(pen, x, y, size * 3.4, color, isDark ? 0.55 : 0.4);
	pen.lineCap = "round";
	for (let arm = 0; arm < 9; arm++) {
		const at = arm / 8 - 0.5;
		const isInner = arm % 2 === 1;
		const long = size * (isInner ? 2 : 3.3);
		pen.strokeStyle = alpha(color, isInner ? 0.75 : 0.5);
		pen.lineWidth = isInner ? size * 0.13 : size * 0.045;
		pen.beginPath();
		pen.moveTo(x + at * wide * 1.6, y + tall * 0.1);
		for (let step = 1; step <= 8; step++) {
			const down = step / 8;
			pen.lineTo(
				x + at * wide * (1.6 - down * 0.5) + Math.sin(time * 1.1 - down * 4.5 + arm) * size * 0.24 * down,
				y + tall * 0.1 + long * down,
			);
		}
		pen.stroke();
	}
	const bell = pen.createRadialGradient(x - wide * 0.3, y - tall * 0.7, size * 0.05, x, y - tall * 0.3, size * 1.3);
	bell.addColorStop(0, alpha(shine, 0.95));
	bell.addColorStop(0.5, alpha(color, 0.85));
	bell.addColorStop(1, alpha(isDark ? pink : light, 0.6));
	pen.fillStyle = bell;
	pen.beginPath();
	pen.moveTo(x - wide, y + tall * 0.12);
	pen.bezierCurveTo(x - wide * 1.1, y - tall * 1.35, x + wide * 1.1, y - tall * 1.35, x + wide, y + tall * 0.12);
	for (let lobe = 0; lobe < 5; lobe++) {
		const right = x + wide * (1 - lobe * 0.4);
		pen.quadraticCurveTo(right - wide * 0.2, y + tall * 0.34, right - wide * 0.4, y + tall * 0.12);
	}
	pen.fill();
}

export function reef(pen: Pen, moment: Moment): void {
	const { width, height, time, density, seed, palette } = moment;
	const { shine, inks, warm, deep, isDark } = palette;
	const [light, water, pink] = inks;
	const all = [width, height] as const;
	const source = width * (0.38 + random(seed, 1, 1) * 0.2);
	stamp(pen, moment, "water", all, (own) => {
		own.fillStyle = isDark
			? downward(own, 0, height, [light, blend(light, water, 0.7), water, blend(water, deep, 0.7)])
			: downward(own, 0, height, [blend(light, shine, 0.55), light, blend(light, water, 0.65), water]);
		own.fillRect(0, 0, width, height);
		glow(own, source, -height * 0.08, height * 0.75, isDark ? blend(light, shine, 0.6) : shine, isDark ? 0.45 : 0.9);
		ridges(own, moment);
	});
	// Light falls in between the waves above.
	for (let n = 0; n < 9; n++) {
		const at = n / 8 - 0.5;
		const lean = at * 0.95 + 0.05 * Math.sin(time * 0.11 + n * 2);
		const strength = eased(
			Math.sin(time * (0.17 + random(seed, n, 71) * 0.12) + random(seed, n, 72) * TURN),
			-0.75,
			1,
		);
		const [wide, long] = [height * (0.09 + random(seed, n, 73) * 0.1), height * 1.02];
		pen.save();
		pen.translate(source + at * width * 0.42, -height * 0.04);
		pen.rotate(-lean);
		stamp(
			pen,
			moment,
			"ray",
			[64, 256],
			(own) => {
				own.fillStyle = downward(
					own,
					0,
					256,
					[0.8, 0.38, 0.12, 0].map((full) => alpha(shine, full)),
				);
				shape(own, [23, 0, 41, 0, 64, 256, 0, 256]);
				own.fillStyle = downward(
					own,
					0,
					256,
					[0.5, 0.2, 0].map((full) => alpha(shine, full)),
				);
				shape(own, [29, 0, 36, 0, 47, 256, 18, 256]);
			},
			{ x: -wide, y: 0, width: wide * 2, height: long, opacity: strength * (isDark ? 0.3 : 0.62) },
		);
		pen.restore();
	}
	const kelps = Math.round((7 + density * 16) * Math.min(1.6, Math.max(0.5, width / 1200)));
	const plant = (n: number, near: number) => {
		// In two forests, one to each side, and a few between.
		const place = random(seed, n, 81);
		const at = n % 5 === 0 ? 0.3 + place * 0.4 : n % 2 === 0 ? place * 0.24 : 0.76 + place * 0.24;
		kelp(pen, moment, n, at * width, height * (0.26 + random(seed, n, 82) * 0.36) * (0.7 + near * 0.45), near);
	};
	for (let n = 0; n < kelps; n += 2) plant(n, 0.15);
	const small = height * 0.0095;
	school(pen, moment, 0, 16 + Math.round(density * 34), small, {
		body: isDark ? blend(light, shine, 0.75) : blend(water, deep, 0.45),
		fin: isDark ? blend(light, shine, 0.4) : blend(water, deep, 0.25),
		mark: deep,
	});
	jellyfish(pen, moment);
	stamp(pen, moment, "floor", all, (own) => floor(own, moment));
	school(pen, moment, 1, 5 + Math.round(density * 6), height * 0.021, {
		body: warm,
		fin: blend(warm, pink, 0.55),
		mark: isDark ? blend(water, shine, 0.6) : shine,
	});
	school(pen, moment, 2, 10 + Math.round(density * 18), small * 1.25, {
		body: pink,
		fin: blend(pink, warm, 0.35),
		mark: shine,
	});
	for (let n = 1; n < kelps; n += 3) plant(n, 0.6 + 0.4 * random(seed, n, 83));
	for (let n = 0; n < 26 + density * 40; n++) {
		const from = Math.floor(random(seed, n, 91) * 4);
		const rise = height * 0.95;
		const up = wrapped(random(seed, n, 92) * rise + time * (22 + random(seed, n, 93) * 22), rise);
		const radius = (1.3 + random(seed, n, 94) ** 2 * 6.5) * (0.65 + (up / rise) * 0.6);
		const x =
			width * (0.08 + random(seed, from, 95) * 0.84) +
			(random(seed, n, 96) - 0.5) * 46 +
			Math.sin(up * 0.03 + n) * 7;
		const y = height * 0.92 - up;
		pen.fillStyle = alpha(shine, isDark ? 0.16 : 0.32);
		disc(pen, x, y, radius);
		pen.strokeStyle = alpha(shine, isDark ? 0.5 : 0.9);
		pen.lineWidth = Math.max(0.7, radius * 0.16);
		pen.stroke();
		pen.fillStyle = alpha(shine, isDark ? 0.7 : 1);
		disc(pen, x - radius * 0.35, y - radius * 0.38, radius * 0.2);
	}
	if (!isDark) return;
	// What glows by itself, a little of it at a time.
	for (let n = 0; n < 34 + density * 40; n++) {
		const lit = Math.max(0, Math.sin(time * (0.35 + random(seed, n, 101) * 0.4) + random(seed, n, 102) * TURN));
		if (lit === 0) continue;
		const x = wrapped(random(seed, n, 103) * width + Math.sin(time * 0.12 + n) * 30, width);
		const y = height * (0.2 + random(seed, n, 104) * 0.75) + Math.cos(time * 0.17 + n * 2) * 16;
		const color = n % 3 === 0 ? pink : blend(light, shine, 0.75);
		glow(pen, x, y, 5 + random(seed, n, 105) * 9, color, lit);
		pen.fillStyle = alpha(shine, lit);
		disc(pen, x, y, 1.1);
	}
}
